const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { hasColumns } = require('./schemaCheck');
const { randomUUID: uuidv4 } = require('crypto');   // Node's built-in
const privacy = require('./privacy');

// Open community rooms. Anyone in a room's audience (a network-wide room, or
// their own chapter's) can read and post; there is no join step.
//
// GET    /api/v1/forum?replies=1              - recent replies to my messages (notification pop-ups)
// GET    /api/v1/forum                        - rooms I can see, with last message + unread count
// GET    /api/v1/forum?roomId=&v=             - latest messages of a room; {unchanged:true} when v is current
// POST   /api/v1/forum {roomId, body, replyToId?}   - post a message
// DELETE /api/v1/forum/:messageId             - remove a message (its author, or an admin who covers it)
// GET    /api/v1/forum?admin=1&chapterId=     - admin: rooms for a chapter (+ network-wide), archived included
// POST   /api/v1/forum {action:'create-room', chapterId|null, name, description}   - admin
// POST   /api/v1/forum {action:'set-archived', roomId, archived}                   - admin

const MAX_CHARS = 1500;
const LIMIT = 100;
const PER_MINUTE = 20;
const MIN_GAP_MS = 1200;
const ADMIN_ROLES = ['chapter_admin', 'super_admin'];

const isMissingTable = (e) => e && e.code === '42P01';
const VERSION_SQL = `to_char(MAX(updated_at), 'YYYY-MM-DD"T"HH24:MI:SS.US')`;

async function loadVisibleRoom(pool, roomId, user) {
  if (!/^[0-9a-f-]{36}$/i.test(String(roomId || ''))) return null;
  const r = await pool.query(
    `SELECT id, chapter_id, name, archived FROM forum_rooms
     WHERE id = $1 AND (chapter_id IS NULL OR chapter_id = $2::uuid)`,
    [roomId, user.chapterId || null]
  );
  return r.rows[0] || null;
}

// May this admin moderate this message? Super admins always; a chapter admin
// when the room is their chapter's, or the author is one of their members.
async function adminCovers(pool, admin, msg) {
  if (admin.role === 'super_admin') return true;
  if (admin.role !== 'chapter_admin') return false;
  if (msg.room_chapter_id && msg.room_chapter_id === admin.chapterId) return true;
  const s = await pool.query('SELECT chapter_id FROM users WHERE id = $1', [msg.sender_id]);
  return !!(s.rows[0] && s.rows[0].chapter_id && s.rows[0].chapter_id === admin.chapterId);
}

async function handle(req, res, { id } = {}) {
  const pool = getPool();
  try {
    const user = requireAuth(req, res);
    if (!user) return;
    const body = req.body || {};

    // ---- admin: room list ----
    if (req.method === 'GET' && req.query.admin) {
      if (!requireRole(req, res, ADMIN_ROLES)) return;
      const chapterId = req.query.chapterId;
      if (!chapterId || !canActOnChapter(user, chapterId)) return respondError(res, 403, 'You can only view your own chapter');
      const r = await pool.query(
        `SELECT r.id, r.chapter_id, r.name, r.description, r.archived, r.created_at,
                (SELECT COUNT(*)::int FROM forum_messages m WHERE m.room_id = r.id AND m.deleted_at IS NULL) AS message_count
         FROM forum_rooms r WHERE r.chapter_id = $1 OR r.chapter_id IS NULL
         ORDER BY (r.chapter_id IS NULL) DESC, r.archived ASC, r.created_at ASC`,
        [chapterId]
      );
      return respondSuccess(res, 200, { data: r.rows });
    }

    // ---- member: recent replies to my messages (for the notification pop-ups) ----
    if (req.method === 'GET' && req.query.replies) {
      const r = await pool.query(
        `SELECT m.id, m.room_id, m.body, m.created_at, r.name AS room_name, u.first_name, u.last_name, u.role AS author_role
         FROM forum_messages m
         JOIN forum_messages p ON p.id = m.reply_to_id AND p.sender_id = $1
         JOIN forum_rooms r ON r.id = m.room_id
         JOIN users u ON u.id = m.sender_id
         WHERE m.sender_id <> $1 AND m.deleted_at IS NULL AND r.archived = FALSE
           AND (r.chapter_id IS NULL OR r.chapter_id = $2::uuid)
           AND m.created_at > NOW() - INTERVAL '1 day'
           ${(await privacy.ready(pool)) ? privacy.notBlockedSql('$1', 'm.sender_id') : ''}
         ORDER BY m.created_at DESC LIMIT 15`,
        [user.id, user.chapterId || null]
      );
      return respondSuccess(res, 200, { data: r.rows });
    }

    // ---- member: rooms ----
    if (req.method === 'GET' && !req.query.roomId) {
      const blockedRooms = await privacy.ready(pool);
      const r = await pool.query(
        `SELECT r.id, r.name, r.description, r.chapter_id,
                lm.body AS last_body, lm.created_at AS last_at, lm.first_name AS last_first, lm.sender_id AS last_sender_id,
                (SELECT COUNT(*)::int FROM (
                   SELECT 1 FROM forum_messages m
                   WHERE m.room_id = r.id AND m.deleted_at IS NULL AND m.sender_id <> $1
                     AND m.created_at > COALESCE(fr.last_read_at, NOW() - INTERVAL '1 day')
                     ${blockedRooms ? privacy.notBlockedSql('$1', 'm.sender_id') : ''}
                   LIMIT 99) c) AS unread
         FROM forum_rooms r
         LEFT JOIN forum_reads fr ON fr.room_id = r.id AND fr.user_id = $1
         LEFT JOIN LATERAL (
           SELECT m.body, m.created_at, m.sender_id, u.first_name FROM forum_messages m
           JOIN users u ON u.id = m.sender_id
           WHERE m.room_id = r.id AND m.deleted_at IS NULL ${blockedRooms ? privacy.notBlockedSql('$1', 'm.sender_id') : ''} ORDER BY m.created_at DESC LIMIT 1
         ) lm ON true
         WHERE r.archived = FALSE AND (r.chapter_id IS NULL OR r.chapter_id = $2::uuid)
         ORDER BY (r.chapter_id IS NULL) DESC, lm.created_at DESC NULLS LAST, r.name ASC`,
        [user.id, user.chapterId || null]
      );
      return respondSuccess(res, 200, { data: r.rows });
    }

    // ---- member: one room's messages ----
    if (req.method === 'GET') {
      const room = await loadVisibleRoom(pool, req.query.roomId, user);
      if (!room || room.archived) return respondError(res, 404, 'Room not found');
      const hideBlocked = await privacy.ready(pool);
      const editCol = await hasColumns(pool, 'forum_messages', ['edited_at']);
      const ver = await pool.query(`SELECT ${VERSION_SQL} AS v FROM forum_messages WHERE room_id = $1`, [room.id]);
      const v = ver.rows[0].v || '';
      if (req.query.v && req.query.v === v) return respondSuccess(res, 200, { unchanged: true, v });
      const r = await pool.query(
        `SELECT * FROM (
           SELECT m.id, m.sender_id, m.created_at, m.reply_to_id,
                  CASE WHEN m.deleted_at IS NULL THEN m.body END AS body,
                  (m.deleted_at IS NOT NULL) AS removed,
                  u.first_name, u.last_name, u.role AS author_role${editCol ? ', m.edited_at' : ''},
                  CASE WHEN p.deleted_at IS NULL THEN LEFT(p.body, 140) END AS reply_body,
                  pu.first_name AS reply_first
           FROM forum_messages m
           JOIN users u ON u.id = m.sender_id
           LEFT JOIN forum_messages p ON p.id = m.reply_to_id
           LEFT JOIN users pu ON pu.id = p.sender_id
           WHERE m.room_id = $1 ${hideBlocked ? privacy.notBlockedSql('$2', 'm.sender_id') : ''}
           ORDER BY m.created_at DESC LIMIT ${LIMIT}
         ) latest ORDER BY created_at ASC`,
        hideBlocked ? [room.id, user.id] : [room.id]
      ).then(rs => rs.rows.map(m => ({ ...m, edited: !!m.edited_at })));
      await pool.query(
        `INSERT INTO forum_reads (user_id, room_id, last_read_at) VALUES ($1, $2, NOW())
         ON CONFLICT (user_id, room_id) DO UPDATE SET last_read_at = NOW()`,
        [user.id, room.id]
      );
      return respondSuccess(res, 200, { data: r, v, room: { id: room.id, name: room.name } });
    }

    // ---- member: post ----
    if (req.method === 'POST' && (body.action === 'edit-message')) {
      const text = typeof body.body === 'string' ? body.body.trim() : '';
      if (!text) return respondError(res, 400, 'Please write something first.');
      if (text.length > MAX_CHARS) return respondError(res, 400, `Messages can be up to ${MAX_CHARS} characters.`);
      const m = await pool.query(
        `SELECT m.id, m.sender_id, m.deleted_at, m.created_at, r.archived AS room_archived
         FROM forum_messages m JOIN forum_rooms r ON r.id = m.room_id WHERE m.id = $1`,
        [body.id]
      );
      const msg = m.rows[0];
      if (!msg) return respondError(res, 404, 'Message not found');
      if (msg.sender_id !== user.id) return respondError(res, 403, 'You can only edit your own messages');
      if (msg.deleted_at || msg.room_archived) return respondError(res, 409, "This message can't be edited.");
      const hasEdit = await hasColumns(pool, 'forum_messages', ['edited_at']);
      if (Date.now() - new Date(msg.created_at).getTime() > 24 * 3600e3) {
        return respondError(res, 409, 'Edits close 24 hours after posting.');
      }
      await pool.query(
        `UPDATE forum_messages SET body = $2${hasEdit ? ', edited_at = NOW()' : ''}, updated_at = NOW() WHERE id = $1`,
        [body.id, text]
      );
      return respondSuccess(res, 200, { ok: true });
    }

    if (req.method === 'POST' && !body.action) {
      const text = typeof body.body === 'string' ? body.body.trim() : '';
      if (!text) return respondError(res, 400, 'Please write something first.');
      if (text.length > MAX_CHARS) return respondError(res, 400, `Messages can be up to ${MAX_CHARS} characters.`);
      const room = await loadVisibleRoom(pool, body.roomId, user);
      if (!room || room.archived) return respondError(res, 404, 'Room not found');

      const recent = await pool.query(
        `SELECT COUNT(*)::int AS n,
                COALESCE(EXTRACT(EPOCH FROM (NOW() - MAX(created_at))), 999) AS gap
         FROM forum_messages WHERE sender_id = $1 AND created_at > NOW() - INTERVAL '1 minute'`,
        [user.id]
      );
      if (recent.rows[0].n >= PER_MINUTE || Number(recent.rows[0].gap) * 1000 < MIN_GAP_MS) {
        return respondError(res, 429, 'You\'re sending messages very fast. Take a breath and try again in a moment.');
      }

      let replyTo = null;
      if (body.replyToId) {
        const p = await pool.query('SELECT id FROM forum_messages WHERE id = $1 AND room_id = $2', [body.replyToId, room.id]);
        replyTo = p.rows[0] ? p.rows[0].id : null;
      }
      const messageId = uuidv4();
      const ins = await pool.query(
        `INSERT INTO forum_messages (id, room_id, sender_id, body, reply_to_id) VALUES ($1, $2, $3, $4, $5) RETURNING created_at`,
        [messageId, room.id, user.id, text, replyTo]
      );
      // Someone replied to you: a phone alert (does nothing unless they turned alerts on).
      if (replyTo) {
        try {
          const orig = await pool.query('SELECT sender_id FROM forum_messages WHERE id = $1', [replyTo]);
          const who = await pool.query('SELECT first_name FROM users WHERE id = $1', [user.id]);
          if (orig.rows[0] && orig.rows[0].sender_id !== user.id) {
            await require('../push').notify(pool, [orig.rows[0].sender_id], { title: `${(who.rows[0] && who.rows[0].first_name) || 'Someone'} replied to you`, body: `#${room.name}: ${text}`, url: '/community', tag: `reply-${room.id}`, category: 'replies' });
          }
        } catch (e) { /* alerts never block a post */ }
      }
      return respondSuccess(res, 201, { id: messageId, created_at: ins.rows[0].created_at });
    }

    // ---- remove a message ----
    // The id may arrive as a path segment or a query param: Vercel's routing on the Hub's
    // deployment only ever reaches this function at /api/v1/<one-segment>, so path ids
    // silently 404 at the edge. Query ids keep every method on the working shape.
    if (req.method === 'DELETE' && (id || req.query.id)) {
      const msgId = id || req.query.id;
      const m = await pool.query(
        `SELECT m.id, m.sender_id, m.deleted_at, r.chapter_id AS room_chapter_id
         FROM forum_messages m JOIN forum_rooms r ON r.id = m.room_id WHERE m.id = $1`,
        [msgId]
      );
      const msg = m.rows[0];
      if (!msg) return respondError(res, 404, 'Message not found');
      const own = msg.sender_id === user.id;
      if (!own && !(ADMIN_ROLES.includes(user.role) && await adminCovers(pool, user, msg))) {
        return respondError(res, 403, 'You can only remove your own messages');
      }
      if (!msg.deleted_at) {
        await pool.query(
          'UPDATE forum_messages SET deleted_at = NOW(), deleted_by = $2, updated_at = NOW() WHERE id = $1',
          [msgId, user.id]
        );
        if (!own) {
          try {
            await pool.query(
              `INSERT INTO moderation_log (admin_id, action, target_user_id, note) VALUES ($1, 'remove-message', $2, NULL)`,
              [user.id, msg.sender_id]
            );
          } catch (e) { /* log is best-effort if safety_v1 hasn't run */ }
        }
      }
      return respondSuccess(res, 200, { ok: true });
    }

    // ---- admin: rooms ----
    if (req.method === 'POST' && (body.action === 'create-room' || body.action === 'set-archived')) {
      if (!requireRole(req, res, ADMIN_ROLES)) return;

      if (body.action === 'create-room') {
        const name = typeof body.name === 'string' ? body.name.trim().slice(0, 60) : '';
        if (!name) return respondError(res, 400, 'A room needs a name');
        const description = typeof body.description === 'string' ? body.description.trim().slice(0, 200) || null : null;
        const chapterId = body.chapterId || null;
        if (chapterId === null) {
          if (user.role !== 'super_admin') return respondError(res, 403, 'Only a super admin can create a network-wide room');
        } else if (!canActOnChapter(user, chapterId)) {
          return respondError(res, 403, 'You can only create rooms in your own chapter');
        }
        const dup = await pool.query(
          `SELECT 1 FROM forum_rooms WHERE lower(name) = lower($1) AND chapter_id IS NOT DISTINCT FROM $2::uuid`,
          [name, chapterId]
        );
        if (dup.rows.length) return respondError(res, 400, 'A room with that name already exists');
        const roomId = uuidv4();
        await pool.query(
          'INSERT INTO forum_rooms (id, chapter_id, name, description, created_by) VALUES ($1, $2, $3, $4, $5)',
          [roomId, chapterId, name, description, user.id]
        );
        return respondSuccess(res, 201, { id: roomId });
      }

      const rr = await pool.query('SELECT id, chapter_id FROM forum_rooms WHERE id = $1', [body.roomId]);
      const room = rr.rows[0];
      if (!room) return respondError(res, 404, 'Room not found');
      const allowed = room.chapter_id === null ? user.role === 'super_admin' : canActOnChapter(user, room.chapter_id);
      if (!allowed) return respondError(res, 403, 'You can\'t manage this room');
      await pool.query('UPDATE forum_rooms SET archived = $2 WHERE id = $1', [room.id, !!body.archived]);
      return respondSuccess(res, 200, { ok: true });
    }

    return respondError(res, 404, 'Not found');
  } catch (e) {
    if (isMissingTable(e)) {
      return respondError(res, 503, 'Community rooms aren\'t switched on yet. Please check back soon.');
    }
    throw e;
  }
}

module.exports = { handle };
