const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { v4: uuidv4 } = require('uuid');

// POST /api/v1/memberships  - admit a user into a cohort (chapter_admin of that chapter, or super_admin)
// GET  /api/v1/memberships  - the current user's own cohort membership, if any
//
// Deliberately no /:id segment for the GET case - the user is always
// identified from the auth token, never from the URL. (A deployed
// instance of this app was observed never invoking this function at
// all for the old /api/v1/memberships/me shape - Vercel's routing
// swallowed the extra segment before it reached our code - so this
// also sidesteps that.)
async function handle(req, res, { id }) {
  const pool = getPool();

  if (req.method === 'GET') {
    const user = requireAuth(req, res);
    if (!user) return;

    const result = await pool.query(
      `SELECT m.id, m.status, m.created_at,
              c.id AS cohort_id, c.name AS cohort_name, c.status AS cohort_status,
              ch.id AS chapter_id, ch.name AS chapter_name
       FROM memberships m
       JOIN cohorts c ON c.id = m.cohort_id
       JOIN chapters ch ON ch.id = c.chapter_id
       WHERE m.user_id = $1
       ORDER BY m.created_at DESC
       LIMIT 1`,
      [user.id]
    );
    return respondSuccess(res, 200, { data: result.rows[0] || null });
  }

  if (req.method === 'POST' && !id) {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;

    const { cohortId, userId } = req.body || {};
    if (!cohortId || !userId) {
      return respondError(res, 400, 'cohortId and userId are required');
    }

    const cohortResult = await pool.query('SELECT id, chapter_id FROM cohorts WHERE id = $1', [cohortId]);
    const cohort = cohortResult.rows[0];
    if (!cohort) return respondError(res, 404, 'Cohort not found');
    if (!canActOnChapter(admin, cohort.chapter_id)) {
      return respondError(res, 403, 'You can only admit students into your own chapter');
    }

    const membershipId = uuidv4();
    try {
      await pool.query(
        'INSERT INTO memberships (id, cohort_id, user_id, status) VALUES ($1, $2, $3, $4)',
        [membershipId, cohortId, userId, 'admitted']
      );
    } catch (err) {
      if (err.code === '23505') { // unique_violation
        return respondError(res, 409, 'This user already has a membership in this cohort');
      }
      throw err;
    }

    // Admitting someone into a cohort ties them to that chapter, and
    // promotes a plain community member to 'cohort_member' so future
    // logins get full curriculum access. Never downgrades an admin
    // role. 'member' is the legacy default from before community
    // members got auto-assigned a chapter at registration; both are
    // handled so nobody falls through the cracks.
    await pool.query(
      `UPDATE users SET chapter_id = $1,
         role = CASE WHEN role IN ('member', 'community_member') THEN 'cohort_member' ELSE role END
       WHERE id = $2`,
      [cohort.chapter_id, userId]
    );

    return respondSuccess(res, 201, { id: membershipId, cohortId, userId, status: 'admitted' });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
