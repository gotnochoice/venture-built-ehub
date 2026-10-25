const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');

// GET /api/v1/leaderboard
//
// Rolling 90-day window, effort only - never venture size or outcome.
// Score = Builder Log entries + approved Cohort submissions + sessions
// attended, each in the last 90 days. Opt-in: only profiles with
// leaderboard_opt_in = true are ranked at all. Returns the public top
// 10 plus the caller's own rank/score even when they're outside it, so
// someone can see where they stand without the whole chapter being
// visible to them (see the Member and Admin Plan's "protect a beginner
// from looking last" concern).
async function handle(req, res) {
  const pool = getPool();
  const user = requireAuth(req, res);
  if (!user) return;

  if (req.method !== 'GET') return respondError(res, 404, 'Not found');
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
     JOIN profiles p ON p.user_id = u.id
     WHERE u.chapter_id = $1 AND p.leaderboard_opt_in = true
     ORDER BY score DESC, u.first_name ASC`,
    [user.chapterId]
  );

  const ranked = scored.rows.map((row, i) => ({
    rank: i + 1,
    userId: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    score: Number(row.score),
  }));

  const mine = ranked.find(r => r.userId === user.id) || null;

  return respondSuccess(res, 200, { data: { top: ranked.slice(0, 10), mine } });
}

module.exports = { handle };
