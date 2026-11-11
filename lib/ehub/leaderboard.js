const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');
const { hasColumns } = require('./schemaCheck');
const privacy = require('./privacy');

// GET /api/v1/leaderboard
//
// Rolling 90-day window, effort only - never venture size or outcome.
// Score = Builder Log entries + approved Cohort submissions + sessions
// attended, each in the last 90 days. Every Club and Cohort member is ranked:
// it is part of the programme, not an opt-in. Returns the public top
// 10 plus the caller's own rank/score even when they're outside it, so
// someone can see where they stand without the whole chapter being
// visible to them (see the Member and Admin Plan's "protect a beginner
// from looking last" concern).
//
// Cohort and Club are scored separately, not pooled into one ranking -
// their programs have different goals/curricula, so a Club member's
// effort shouldn't be judged against a Cohort member's and vice versa.
// A community member has no leaderboard at all yet (ranked roles below).
const RANKED_ROLES = ['cohort_member', 'club_member'];

async function handle(req, res) {
  const pool = getPool();
  const user = requireAuth(req, res);
  if (!user) return;

  if (req.method !== 'GET') return respondError(res, 404, 'Not found');
  // A mentor looks at one board at a time (?board=club or cohort) and is not ranked on it.
  const asMentor = user.role === 'mentor';
  const boardRole = asMentor ? (req.query && req.query.board === 'club' ? 'club_member' : 'cohort_member') : user.role;
  if (!asMentor && !RANKED_ROLES.includes(user.role)) return respondSuccess(res, 200, { data: { top: [], mine: null } });
  if (!user.chapterId) return respondSuccess(res, 200, { data: { top: [], mine: null } });

  const scored = await pool.query(
    `SELECT u.id, u.first_name, u.last_name,
       (SELECT COUNT(*) FROM builder_log_entries b WHERE b.user_id = u.id AND b.created_at >= NOW() - INTERVAL '90 days')
       +
       (SELECT COUNT(*) FROM submissions s WHERE s.submitted_by = u.id AND s.status = 'approved' AND s.created_at >= NOW() - INTERVAL '90 days')
       +
       (SELECT COUNT(*) FROM attendance a WHERE a.user_id = u.id AND a.checked_in_at >= NOW() - INTERVAL '90 days')
       AS score
     FROM users u
     WHERE u.chapter_id = $1 AND u.role = $2 ${(await hasColumns(pool, 'users', ['suspended_at'])) ? 'AND u.suspended_at IS NULL' : ''}
     ORDER BY score DESC, u.first_name ASC`,
    [user.chapterId, boardRole]
  );

  const ranked = scored.rows.map((row, i) => ({
    rank: i + 1,
    userId: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    score: Number(row.score),
  }));

  const mine = ranked.find(r => r.userId === user.id) || null;

  // Someone you've blocked (or who blocked you) doesn't appear on your board.
  const hidden = new Set();
  if (await privacy.ready(pool)) {
    const b = await pool.query('SELECT blocker_id, blocked_id FROM member_blocks WHERE blocker_id = $1 OR blocked_id = $1', [user.id]);
    b.rows.forEach(x => { hidden.add(x.blocker_id); hidden.add(x.blocked_id); });
    hidden.delete(user.id);
  }

  return respondSuccess(res, 200, { data: { top: ranked.filter(r => !hidden.has(r.userId)).slice(0, 10), mine } });
}

module.exports = { handle };
