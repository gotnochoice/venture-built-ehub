const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');
const { hasColumns } = require('./schemaCheck');

// Member privacy + blocking.
//
// GET  /api/v1/privacy                        - my settings and the people I've blocked
// PUT  /api/v1/privacy {hideFromDirectory?, limitedProfile?, requestsFrom?}
// POST /api/v1/privacy {action:'block'|'unblock', userId}
//
// Blocking is two-way: neither person sees or contacts the other (directory,
// search, Community, profiles, requests, chats). Blocking also ends any existing
// connection, which is what switches their chat off. Admins can still see
// everyone: they need to for reports and safety.
//
// The helpers at the bottom are used by the other modules to enforce this. They
// do nothing until privacy_v1.sql has run, so the hub behaves as before.

const REQUESTS_FROM = ['everyone', 'chapter'];
const isMissingTable = (e) => e && e.code === '42P01';

async function ready(pool) {
  return (await hasColumns(pool, 'member_blocks', ['blocker_id', 'blocked_id']))
      && (await hasColumns(pool, 'member_privacy', ['user_id', 'hide_from_directory', 'limited_profile', 'requests_from']));
}

// SQL: leave out anyone blocked either way. `me` is a parameter ("$2"), `col` a user id column.
function notBlockedSql(me, col) {
  return `AND NOT EXISTS (SELECT 1 FROM member_blocks bl
            WHERE (bl.blocker_id = ${me} AND bl.blocked_id = ${col}) OR (bl.blocker_id = ${col} AND bl.blocked_id = ${me}))`;
}

// SQL: leave out members who hide from the directory / limit their profile, unless
// `connectedExpr` (an EXISTS(...) for "I'm connected to col") says otherwise.
function visibleSql(col, connectedExpr) {
  return `AND (${connectedExpr} OR NOT EXISTS (SELECT 1 FROM member_privacy mp
            WHERE mp.user_id = ${col} AND (mp.hide_from_directory OR mp.limited_profile)))`;
}

async function isBlocked(pool, a, b) {
  if (!(await ready(pool))) return false;
  const r = await pool.query(
    `SELECT 1 FROM member_blocks WHERE (blocker_id = $1 AND blocked_id = $2) OR (blocker_id = $2 AND blocked_id = $1) LIMIT 1`,
    [a, b]
  );
  return r.rows.length > 0;
}

async function settingsOf(pool, userId) {
  const r = await pool.query('SELECT hide_from_directory, limited_profile, requests_from FROM member_privacy WHERE user_id = $1', [userId]);
  const row = r.rows[0] || {};
  return {
    hideFromDirectory: !!row.hide_from_directory,
    limitedProfile: !!row.limited_profile,
    requestsFrom: row.requests_from || 'everyone',
  };
}

async function handle(req, res) {
  const user = requireAuth(req, res);
  if (!user) return;
  const pool = getPool();

  if (!(await ready(pool))) {
    if (req.method === 'GET') {
      return respondSuccess(res, 200, { settings: { hideFromDirectory: false, limitedProfile: false, requestsFrom: 'everyone' }, blocked: [], unavailable: true });
    }
    return respondError(res, 503, 'Privacy settings aren\'t switched on yet. Please check back soon.');
  }

  if (req.method === 'GET') {
    const blocked = await pool.query(
      `SELECT u.id, u.first_name, u.last_name FROM member_blocks b JOIN users u ON u.id = b.blocked_id
       WHERE b.blocker_id = $1 ORDER BY b.created_at DESC`,
      [user.id]
    );
    return respondSuccess(res, 200, { settings: await settingsOf(pool, user.id), blocked: blocked.rows });
  }

  if (req.method === 'PUT') {
    const body = req.body || {};
    const cur = await settingsOf(pool, user.id);
    const next = {
      hideFromDirectory: typeof body.hideFromDirectory === 'boolean' ? body.hideFromDirectory : cur.hideFromDirectory,
      limitedProfile: typeof body.limitedProfile === 'boolean' ? body.limitedProfile : cur.limitedProfile,
      requestsFrom: REQUESTS_FROM.includes(body.requestsFrom) ? body.requestsFrom : cur.requestsFrom,
    };
    await pool.query(
      `INSERT INTO member_privacy (user_id, hide_from_directory, limited_profile, requests_from, updated_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (user_id) DO UPDATE SET hide_from_directory = $2, limited_profile = $3, requests_from = $4, updated_at = NOW()`,
      [user.id, next.hideFromDirectory, next.limitedProfile, next.requestsFrom]
    );
    return respondSuccess(res, 200, { settings: next });
  }

  if (req.method === 'POST') {
    const { action, userId } = req.body || {};
    if (!/^[0-9a-f-]{36}$/i.test(String(userId || ''))) return respondError(res, 400, 'Pick a member.');
    if (userId === user.id) return respondError(res, 400, 'You can\'t block yourself.');
    if (action === 'block') {
      const t = await pool.query('SELECT id FROM users WHERE id = $1', [userId]);
      if (!t.rows[0]) return respondError(res, 404, 'Member not found');
      await pool.query('INSERT INTO member_blocks (blocker_id, blocked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [user.id, userId]);
      // End any connection or pending request between them (this also switches off their chat).
      await pool.query(
        `DELETE FROM connections WHERE (requester_id = $1 AND recipient_id = $2) OR (requester_id = $2 AND recipient_id = $1)`,
        [user.id, userId]
      );
      return respondSuccess(res, 200, { ok: true });
    }
    if (action === 'unblock') {
      await pool.query('DELETE FROM member_blocks WHERE blocker_id = $1 AND blocked_id = $2', [user.id, userId]);
      return respondSuccess(res, 200, { ok: true });
    }
    return respondError(res, 400, 'Unknown action');
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle, ready, notBlockedSql, visibleSql, isBlocked, settingsOf };
