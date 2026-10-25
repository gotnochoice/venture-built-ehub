const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');

// GET   /api/v1/profile                    - my own profile
// GET   /api/v1/profile?userId=...         - another member's profile (same
//                                             chapter only - this is the in-hub
//                                             view, not the public /profile/x
//                                             layer, which isn't built yet)
// GET   /api/v1/profile?journey=1          - my own profile plus their Builder
//                                             Log entries and Cohort submissions,
//                                             merged into one "journey" feed,
//                                             newest first, and a 30-day activity
//                                             count (the visible-path-to-Cohort signal)
// GET   /api/v1/profile?userId=...&journey=1  - same, for another member in your chapter
// PATCH /api/v1/profile  - edit it: what I'm building, skills,
//                           what I'm looking for, bio, leaderboard opt-in
//
// Deliberately no /:id segment here for the "me" case - the caller is
// always identified from the auth token for PATCH. (A deployed instance
// of this app was observed never invoking this function at all for the
// old /api/v1/profile/me shape - Vercel's routing swallowed the extra
// segment before it reached our code - so this also sidesteps that.)
async function handle(req, res) {
  const pool = getPool();
  const user = requireAuth(req, res);
  if (!user) return;

  if (req.method === 'GET') {
    const targetUserId = req.query.userId || user.id;
    const isSelf = targetUserId === user.id;

    if (!isSelf) {
      const targetResult = await pool.query(
        'SELECT id, first_name, last_name, chapter_id FROM users WHERE id = $1',
        [targetUserId]
      );
      const target = targetResult.rows[0];
      if (!target) return respondError(res, 404, 'User not found');
      if (!user.chapterId || target.chapter_id !== user.chapterId) {
        return respondError(res, 403, 'You can only view profiles of members in your own chapter');
      }
    }

    const profileResult = await pool.query('SELECT * FROM profiles WHERE user_id = $1', [targetUserId]);
    const profile = profileResult.rows[0] || null;

    if (!req.query.journey) {
      return respondSuccess(res, 200, { data: profile });
    }

    const [logResult, submissionResult, recentCountResult] = await Promise.all([
      pool.query(
        `SELECT id, body, milestone_type, evidence_url, created_at
         FROM builder_log_entries WHERE user_id = $1 ORDER BY created_at DESC`,
        [targetUserId]
      ),
      pool.query(
        `SELECT s.id, s.content, s.status, s.created_at,
                a.title AS assignment_title, w.week_number, w.title AS week_title
         FROM submissions s
         JOIN assignments a ON a.id = s.assignment_id
         JOIN weeks w ON w.id = a.week_id
         WHERE s.submitted_by = $1
         ORDER BY s.created_at DESC`,
        [targetUserId]
      ),
      pool.query(
        `SELECT
           (SELECT COUNT(*) FROM builder_log_entries WHERE user_id = $1 AND created_at >= NOW() - INTERVAL '30 days')
           +
           (SELECT COUNT(*) FROM submissions WHERE submitted_by = $1 AND created_at >= NOW() - INTERVAL '30 days')
           AS count`,
        [targetUserId]
      ),
    ]);

    return respondSuccess(res, 200, {
      data: {
        profile,
        logEntries: logResult.rows,
        submissions: submissionResult.rows,
        recentActivityCount: Number(recentCountResult.rows[0].count),
      },
    });
  }

  if (req.method === 'PATCH') {
    const {
      department, yearLevel, skills, whatBuilding, lookingFor, bio,
      availability, stage, lookingForRole, openToCoBuild, leaderboardOptIn,
    } = req.body || {};
    const result = await pool.query(
      `UPDATE profiles SET
         department = COALESCE($1, department),
         year_level = COALESCE($2, year_level),
         skills = COALESCE($3, skills),
         what_building = COALESCE($4, what_building),
         looking_for = COALESCE($5, looking_for),
         bio = COALESCE($6, bio),
         availability = COALESCE($7, availability),
         stage = COALESCE($8, stage),
         looking_for_role = COALESCE($9, looking_for_role),
         open_to_co_build = COALESCE($10, open_to_co_build),
         leaderboard_opt_in = COALESCE($11, leaderboard_opt_in),
         updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $12
       RETURNING *`,
      [
        department ?? null, yearLevel ?? null, skills ?? null, whatBuilding ?? null,
        lookingFor ?? null, bio ?? null, availability ?? null, stage ?? null,
        lookingForRole ?? null, openToCoBuild ?? null, leaderboardOptIn ?? null, user.id,
      ]
    );
    return respondSuccess(res, 200, { data: result.rows[0] });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
