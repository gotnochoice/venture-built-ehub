const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');
const privacy = require('./privacy');
const { randomUUID: uuidv4 } = require('crypto');   // Node's built-in

// Privacy: never return other members' email addresses to members - people
// reach each other through co-builder requests and Messages, not inboxes.
// (Admin-only endpoints still include email for admissions and support.)
// POST /api/v1/connections  - send a connect request, or (with action:'respond')
//                              accept/decline one you received
// GET  /api/v1/connections?box=received|sent    - list requests (defaults to received)
//
// Deliberately no /:id/respond path segment for responding - a
// deployed instance of this app was observed never invoking this
// function at all for URL shapes with an extra segment past the
// resource name (Vercel's routing swallowed it before our code ever
// ran), so the id and status travel in the body of a plain POST
// /api/v1/connections instead, same shape as sending a request.
async function handle(req, res) {
  const pool = getPool();
  const user = requireAuth(req, res);
  if (!user) return;

  if (req.method === 'POST' && (req.body || {}).action === 'respond') {
    const { connectionId, status } = req.body || {};
    if (!connectionId) return respondError(res, 400, 'connectionId is required');
    if (!['accepted', 'declined'].includes(status)) {
      return respondError(res, 400, 'status must be accepted or declined');
    }
    const result = await pool.query(
      `UPDATE connections SET status = $1 WHERE id = $2 AND recipient_id = $3 RETURNING id, status`,
      [status, connectionId, user.id]
    );
    if (!result.rows[0]) return respondError(res, 404, 'Request not found');
    if (status === 'accepted') {
      try {
        const c = await pool.query('SELECT requester_id FROM connections WHERE id = $1', [connectionId]);
        const me = await pool.query('SELECT first_name FROM users WHERE id = $1', [user.id]);
        if (c.rows[0]) await require('../push').notify(pool, [c.rows[0].requester_id], { title: 'Connection accepted', body: `${(me.rows[0] && me.rows[0].first_name) || 'Someone'} accepted your request. Say hi!`, url: '/messages', tag: 'conn-accepted', category: 'connections' });
      } catch (e) { /* alerts never block this */ }
    }
    return respondSuccess(res, 200, { data: result.rows[0] });
  }

  if (req.method === 'POST') {
    const { recipientId, message } = req.body || {};
    if (message && message.length > 500) return respondError(res, 400, 'Keep the note under 500 characters.');
    if (!recipientId) return respondError(res, 400, 'recipientId is required');
    if (recipientId === user.id) return respondError(res, 400, "You can't connect with yourself");

    // Blocks (either way) and the recipient's "who can send me requests" setting.
    if (await privacy.isBlocked(pool, user.id, recipientId)) {
      return respondError(res, 403, 'You can\'t connect with this member.');
    }
    if (await privacy.ready(pool)) {
      const s = await privacy.settingsOf(pool, recipientId);
      if (s.requestsFrom === 'chapter') {
        const same = await pool.query('SELECT (SELECT chapter_id FROM users WHERE id = $1) = (SELECT chapter_id FROM users WHERE id = $2) AS same', [user.id, recipientId]);
        if (!same.rows[0] || !same.rows[0].same) return respondError(res, 403, 'This member only accepts connection requests from their own chapter.');
      }
    }

    // No more than 20 new requests a day, so nobody can spam the directory.
    const sentToday = await pool.query(`SELECT COUNT(*)::int AS n FROM connections WHERE requester_id = $1 AND created_at > NOW() - INTERVAL '1 day'`, [user.id]);
    if (sentToday.rows[0].n >= 20) return respondError(res, 429, 'You\'ve sent a lot of requests today. Please try again tomorrow.');

    const connectionId = uuidv4();
    try {
      await pool.query(
        'INSERT INTO connections (id, requester_id, recipient_id, message) VALUES ($1, $2, $3, $4)',
        [connectionId, user.id, recipientId, message || null]
      );
    } catch (err) {
      if (err.code === '23505') { // unique_violation: already requested this person
        return respondError(res, 409, 'You already sent a request to this person');
      }
      throw err;
    }
    try {
      const me = await pool.query('SELECT first_name FROM users WHERE id = $1', [user.id]);
      await require('../push').notify(pool, [recipientId], { title: 'New connection request', body: `${(me.rows[0] && me.rows[0].first_name) || 'A member'} wants to connect${message ? ': ' + message : ''}`, url: '/directory', tag: 'conn-request', category: 'connections' });
    } catch (e) { /* alerts never block this */ }
    return respondSuccess(res, 201, { id: connectionId, status: 'pending' });
  }

  if (req.method === 'GET') {
    const box = req.query.box === 'sent' ? 'sent' : 'received';
    const column = box === 'sent' ? 'requester_id' : 'recipient_id';
    const otherColumn = box === 'sent' ? 'recipient_id' : 'requester_id';

    const result = await pool.query(
      `SELECT c.id, c.message, c.status, c.created_at,
              u.id AS other_user_id, u.first_name, u.last_name
       FROM connections c
       JOIN users u ON u.id = c.${otherColumn}
       WHERE c.${column} = $1 ${(await privacy.ready(pool)) ? privacy.notBlockedSql('$1', 'u.id') : ''}
       ORDER BY c.created_at DESC`,
      [user.id]
    );
    return respondSuccess(res, 200, { data: result.rows });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
