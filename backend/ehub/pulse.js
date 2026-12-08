const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');
const { hasColumns } = require('./schemaCheck');

// GET /api/v1/pulse - the "what is happening" strip on the dashboard. Counts only, for the member's own
// chapter: nobody is named, so nothing here can expose anyone who chose to stay hidden.
async function one(pool, sql, params) {
  try { return (await pool.query(sql, params)).rows[0].n || 0; } catch (e) { return 0; }
}

async function handle(req, res) {
  if (req.method !== 'GET') return respondError(res, 404, 'Not found');
  const user = requireAuth(req, res); if (!user) return;
  if (!user.chapterId) return respondSuccess(res, 200, { data: { joinedWeek: 0, postsToday: 0, connectionsWeek: 0, opportunitiesWeek: 0, activeToday: 0 } });
  const pool = getPool(); const c = [user.chapterId];
  const MEMBERS = `u.role IN ('community_member', 'club_member', 'cohort_member')`;
  const hasSeen = await hasColumns(pool, 'users', ['last_seen_at']);
  const [joinedWeek, postsToday, connectionsWeek, opportunitiesWeek, activeToday] = await Promise.all([
    one(pool, `SELECT COUNT(*)::int AS n FROM users u WHERE u.chapter_id = $1 AND ${MEMBERS} AND u.created_at >= NOW() - INTERVAL '7 days'`, c),
    one(pool, `SELECT COUNT(*)::int AS n FROM forum_messages m JOIN forum_rooms r ON r.id = m.room_id WHERE r.chapter_id = $1 AND m.deleted_at IS NULL AND m.created_at >= NOW() - INTERVAL '24 hours'`, c),
    one(pool, `SELECT COUNT(*)::int AS n FROM connections x JOIN users u ON u.id = x.requester_id WHERE u.chapter_id = $1 AND x.status = 'accepted' AND x.created_at >= NOW() - INTERVAL '7 days'`, c),
    one(pool, `SELECT COUNT(*)::int AS n FROM opportunities o WHERE o.chapter_id = $1 AND o.status = 'published' AND o.created_at >= NOW() - INTERVAL '7 days'`, c),
    hasSeen ? one(pool, `SELECT COUNT(*)::int AS n FROM users u WHERE u.chapter_id = $1 AND ${MEMBERS} AND u.last_seen_at >= NOW() - INTERVAL '24 hours'`, c) : 0,
  ]);
  return respondSuccess(res, 200, { data: { joinedWeek, postsToday, connectionsWeek, opportunitiesWeek, activeToday } });
}

module.exports = { handle };
