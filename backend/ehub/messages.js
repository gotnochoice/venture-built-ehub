const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');
const { randomUUID: uuidv4 } = require('crypto');   // Node's built-in

const MAX_MESSAGE_CHARS = 2000;
const MAX_PER_MINUTE = 30;   // messages one person can send in a minute, across all chats

// True if this person has already sent too many messages in the last minute.
async function sendingTooFast(pool, userId) {
  const r = await pool.query(`SELECT COUNT(*)::int AS n FROM messages WHERE sender_id = $1 AND created_at > NOW() - INTERVAL '1 minute'`, [userId]);
  return r.rows[0].n >= MAX_PER_MINUTE;
}
const THREAD_LIMIT = 200; // a thread view only ever loads the latest 200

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

// Presence + read receipts need database/migrations/messaging_v1.sql. Until it has been
// run, everything below falls back to the plain behaviour instead of erroring.
let presenceReady = null;
let presenceCheckedAt = 0;
async function hasPresence(pool) {
  // Once the columns exist they stay; until then, re-check every minute so
  // running the migration takes effect without a redeploy.
  if (presenceReady === true || (presenceReady === false && Date.now() - presenceCheckedAt < 60000)) return presenceReady;
  presenceCheckedAt = Date.now();
  try {
    const r = await pool.query(
      `SELECT COUNT(*)::int AS n FROM information_schema.columns
       WHERE table_schema = current_schema()
         AND ((table_name = 'users' AND column_name = 'last_seen_at')
          OR (table_name = 'messages' AND column_name = 'read_at'))`
    );
    presenceReady = r.rows[0].n === 2;
  } catch (e) {
    presenceReady = false;
  }
  return presenceReady;
}

// Bump the caller's last_seen_at, at most once a minute. The hub polls
// /messages?recent=1 every 45s while open, so this keeps "Online" honest.
async function touchPresence(pool, userId) {
  require('./streak').recordVisit(pool, userId).catch(() => {});     // opening the hub keeps the day streak going
  if (!(await hasPresence(pool))) return;
  try {
    await pool.query(
      `UPDATE users SET last_seen_at = NOW()
       WHERE id = $1 AND (last_seen_at IS NULL OR last_seen_at < NOW() - INTERVAL '1 minute')`,
      [userId]
    );
  } catch (e) { /* presence is best-effort */ }
}

// GET  /api/v1/messages?threads=1         - every conversation I'm in, with the
//                                           last message, unread count and the
//                                           other person's last_seen_at
// GET  /api/v1/messages?withUserId=...   - a DM thread with someone you're
//                                           connected with, oldest first
// GET  /api/v1/messages?podId=...        - your pod's shared thread
// POST /api/v1/messages {toUserId, body} - send a DM (only if connected)
// POST /api/v1/messages {podId, body}    - post to your pod's thread
//
// Deliberately simple: no typing indicators or attachments - a list the
// client re-fetches every few seconds while a chat is open is enough. DMs only work between people with an accepted connection;
// this is what makes "Connect" in the directory actually lead
// somewhere instead of just changing a status.
async function handle(req, res) {
  const pool = getPool();
  const user = requireAuth(req, res);
  if (!user) return;
  await touchPresence(pool, user.id);
  const presence = await hasPresence(pool);

  if (req.method === 'GET' && req.query.threads) {
    // DMs: one row per accepted connection, newest conversation first.
    const dms = await pool.query(
      `SELECT u.id AS other_user_id, u.first_name, u.last_name,
              ${presence ? 'u.last_seen_at' : 'NULL::timestamp AS last_seen_at'},
              lm.body AS last_body, lm.created_at AS last_at, lm.sender_id AS last_sender_id,
              ${presence ? `(SELECT COUNT(*)::int FROM messages um
                 WHERE um.sender_id = u.id AND um.recipient_id = $1 AND um.read_at IS NULL)` : '0'} AS unread
       FROM connections c
       JOIN users u ON u.id = CASE WHEN c.requester_id = $1 THEN c.recipient_id ELSE c.requester_id END
       LEFT JOIN LATERAL (
         SELECT body, created_at, sender_id FROM messages m
         WHERE m.pod_id IS NULL
           AND ((m.sender_id = $1 AND m.recipient_id = u.id) OR (m.sender_id = u.id AND m.recipient_id = $1))
         ORDER BY m.created_at DESC LIMIT 1
       ) lm ON true
       WHERE c.status = 'accepted' AND (c.requester_id = $1 OR c.recipient_id = $1)
       ORDER BY lm.created_at DESC NULLS LAST, u.first_name ASC`,
      [user.id]
    );
    const pods = await pool.query(
      `SELECT p.id, p.name,
              (SELECT COUNT(*)::int FROM pod_members x WHERE x.pod_id = p.id) AS member_count,
              lm.body AS last_body, lm.created_at AS last_at, lm.sender_id AS last_sender_id, lm.first_name AS last_sender_name
       FROM pods p
       JOIN pod_members pm ON pm.pod_id = p.id AND pm.user_id = $1
       LEFT JOIN LATERAL (
         SELECT m.body, m.created_at, m.sender_id, su.first_name FROM messages m
         JOIN users su ON su.id = m.sender_id
         WHERE m.pod_id = p.id ORDER BY m.created_at DESC LIMIT 1
       ) lm ON true`,
      [user.id]
    );
    return respondSuccess(res, 200, { data: { dms: dms.rows, pods: pods.rows, presence } });
  }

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
    // Opening the thread marks what they sent me as read.
    if (presence) {
      await pool.query(
        `UPDATE messages SET read_at = NOW()
         WHERE sender_id = $2 AND recipient_id = $1 AND pod_id IS NULL AND read_at IS NULL`,
        [user.id, otherUserId]
      );
    }
    const result = await pool.query(
      `SELECT * FROM (
         SELECT id, sender_id, body, created_at${presence ? ', read_at' : ''} FROM messages
         WHERE pod_id IS NULL
           AND ((sender_id = $1 AND recipient_id = $2) OR (sender_id = $2 AND recipient_id = $1))
         ORDER BY created_at DESC LIMIT ${THREAD_LIMIT}
       ) latest ORDER BY created_at ASC`,
      [user.id, otherUserId]
    );
    let other = null;
    if (presence) {
      const o = await pool.query('SELECT last_seen_at FROM users WHERE id = $1', [otherUserId]);
      other = o.rows[0] || null;
    }
    return respondSuccess(res, 200, { data: result.rows, other });
  }

  if (req.method === 'GET' && req.query.podId) {
    if (!(await isPodMember(pool, req.query.podId, user.id))) {
      return respondError(res, 403, 'You can only view your own pod\'s thread');
    }
    const result = await pool.query(
      `SELECT * FROM (
         SELECT m.id, m.sender_id, m.body, m.created_at, u.first_name, u.last_name
         FROM messages m JOIN users u ON u.id = m.sender_id
         WHERE m.pod_id = $1
         ORDER BY m.created_at DESC LIMIT ${THREAD_LIMIT}
       ) latest ORDER BY created_at ASC`,
      [req.query.podId]
    );
    return respondSuccess(res, 200, { data: result.rows });
  }

  if (req.method === 'POST' && (req.body || {}).toUserId) {
    const { toUserId, body } = req.body || {};
    if (!body || !body.trim()) return respondError(res, 400, 'Please write something first.');
    if (body.length > MAX_MESSAGE_CHARS) return respondError(res, 400, `Messages can be up to ${MAX_MESSAGE_CHARS} characters.`);
    if (!(await areConnected(pool, user.id, toUserId))) {
      return respondError(res, 403, 'You can only message members you\'re connected with');
    }
    if (await sendingTooFast(pool, user.id)) return respondError(res, 429, 'You\'re sending messages very fast. Please slow down for a moment.');
    const messageId = uuidv4();
    const inserted = await pool.query(
      'INSERT INTO messages (id, sender_id, recipient_id, body) VALUES ($1, $2, $3, $4) RETURNING created_at',
      [messageId, user.id, toUserId, body.trim()]
    );
    // A phone alert for the other person (does nothing unless they turned alerts on).
    try {
      const who = await pool.query('SELECT first_name FROM users WHERE id = $1', [user.id]);
      await require('../push').notify(pool, [toUserId], { title: `New message from ${(who.rows[0] && who.rows[0].first_name) || 'a member'}`, body: body.trim(), url: '/messages', tag: `msg-${user.id}`, category: 'messages' });
    } catch (e) { /* alerts never block a message */ }
    return respondSuccess(res, 201, { id: messageId, created_at: inserted.rows[0].created_at });
  }

  if (req.method === 'POST' && (req.body || {}).podId) {
    const { podId, body } = req.body || {};
    if (!body || !body.trim()) return respondError(res, 400, 'Please write something first.');
    if (body.length > MAX_MESSAGE_CHARS) return respondError(res, 400, `Messages can be up to ${MAX_MESSAGE_CHARS} characters.`);
    if (!(await isPodMember(pool, podId, user.id))) {
      return respondError(res, 403, 'You can only post in your own pod\'s thread');
    }
    if (await sendingTooFast(pool, user.id)) return respondError(res, 429, 'You\'re sending messages very fast. Please slow down for a moment.');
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
