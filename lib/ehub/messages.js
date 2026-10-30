const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');
const { v4: uuidv4 } = require('uuid');

async function areConnected(pool, userA, userB) {
  const result = await pool.query(
    `SELECT 1 FROM connections
     WHERE status = 'accepted'
       AND ((requester_id = $1 AND recipient_id = $2) OR (requester_id = $2 AND recipient_id = $1))`,
    [userA, userB]
  );
  return result.rows.length > 0;
}

async function isPodMember(pool, podId, userId) {
  const result = await pool.query(
    'SELECT 1 FROM pod_members WHERE pod_id = $1 AND user_id = $2',
    [podId, userId]
  );
  return result.rows.length > 0;
}

// GET  /api/v1/messages?withUserId=...   - a DM thread with someone you're
//                                           connected with, oldest first
// GET  /api/v1/messages?podId=...        - your pod's shared thread
// POST /api/v1/messages {toUserId, body} - send a DM (only if connected)
// POST /api/v1/messages {podId, body}    - post to your pod's thread
//
// Deliberately simple: no read receipts, typing indicators, or
// attachments - a plain list a client re-fetches on open/interval is
// enough. DMs only work between people with an accepted connection;
// this is what makes "Connect" in the directory actually lead
// somewhere instead of just changing a status.
async function handle(req, res) {
  const pool = getPool();
  const user = requireAuth(req, res);
  if (!user) return;

  // GET /api/v1/messages?recent=1 - the last few messages sent TO you
  // (DMs addressed to you, or posts in your pod's thread), newest
  // first. Purely for the notification toast poll - not a thread view.
  if (req.method === 'GET' && req.query.recent) {
    const result = await pool.query(
      `SELECT m.id, m.sender_id, m.body, m.created_at, m.pod_id, u.first_name, u.last_name
       FROM messages m
       JOIN users u ON u.id = m.sender_id
       WHERE m.sender_id != $1 AND (
         m.recipient_id = $1
         OR m.pod_id IN (SELECT pod_id FROM pod_members WHERE user_id = $1)
       )
       ORDER BY m.created_at DESC
       LIMIT 15`,
      [user.id]
    );
    return respondSuccess(res, 200, { data: result.rows });
  }

  if (req.method === 'GET' && req.query.withUserId) {
    const otherUserId = req.query.withUserId;
    if (!(await areConnected(pool, user.id, otherUserId))) {
      return respondError(res, 403, 'You can only message members you\'re connected with');
    }
    const result = await pool.query(
      `SELECT id, sender_id, body, created_at FROM messages
       WHERE pod_id IS NULL
         AND ((sender_id = $1 AND recipient_id = $2) OR (sender_id = $2 AND recipient_id = $1))
       ORDER BY created_at ASC`,
      [user.id, otherUserId]
    );
    return respondSuccess(res, 200, { data: result.rows });
  }

  if (req.method === 'GET' && req.query.podId) {
    if (!(await isPodMember(pool, req.query.podId, user.id))) {
      return respondError(res, 403, 'You can only view your own pod\'s thread');
    }
    const result = await pool.query(
      `SELECT m.id, m.sender_id, m.body, m.created_at, u.first_name, u.last_name
       FROM messages m JOIN users u ON u.id = m.sender_id
       WHERE m.pod_id = $1
       ORDER BY m.created_at ASC`,
      [req.query.podId]
    );
    return respondSuccess(res, 200, { data: result.rows });
  }

  if (req.method === 'POST' && (req.body || {}).toUserId) {
    const { toUserId, body } = req.body || {};
    if (!body || !body.trim()) return respondError(res, 400, 'body is required');
    if (!(await areConnected(pool, user.id, toUserId))) {
      return respondError(res, 403, 'You can only message members you\'re connected with');
    }
    const messageId = uuidv4();
    await pool.query(
      'INSERT INTO messages (id, sender_id, recipient_id, body) VALUES ($1, $2, $3, $4)',
      [messageId, user.id, toUserId, body.trim()]
    );
    return respondSuccess(res, 201, { id: messageId });
  }

  if (req.method === 'POST' && (req.body || {}).podId) {
    const { podId, body } = req.body || {};
    if (!body || !body.trim()) return respondError(res, 400, 'body is required');
    if (!(await isPodMember(pool, podId, user.id))) {
      return respondError(res, 403, 'You can only post in your own pod\'s thread');
    }
    const messageId = uuidv4();
    await pool.query(
      'INSERT INTO messages (id, sender_id, pod_id, body) VALUES ($1, $2, $3, $4)',
      [messageId, user.id, podId, body.trim()]
    );
    return respondSuccess(res, 201, { id: messageId });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
