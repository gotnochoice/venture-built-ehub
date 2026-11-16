const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { randomUUID: uuidv4 } = require('crypto');   // Node's built-in

// GET  /api/v1/assignments?weekId=...    - list assignments for a week
// GET  /api/v1/assignments?cohortId=...  - every assignment across the whole cohort, with the
//                                           current user's own submission status on each - what
//                                           the dashboard and progress page use to figure out the
//                                           current week, the next thing due, and percent complete
//                                           without fetching all 12 weeks one at a time.
// POST /api/v1/assignments               - create an assignment for a week (chapter_admin of that chapter, or super_admin)
async function handle(req, res, { id }) {
  const pool = getPool();

  if (req.method === 'GET' && !id && req.query.cohortId) {
    const user = requireAuth(req, res);
    if (!user) return;

    if (!['chapter_admin', 'super_admin'].includes(user.role)) {
      const membership = await pool.query(
        `SELECT 1 FROM memberships WHERE cohort_id = $1 AND user_id = $2 AND status = ANY($3)`,
        [req.query.cohortId, user.id, ['admitted', 'graduated']]
      );
      if (membership.rows.length === 0) {
        return respondError(res, 403, 'You are not a member of this cohort');
      }
    }

    const result = await pool.query(
      `SELECT a.id, a.title, a.brief, a.pitch_section,
              w.id AS week_id, w.week_number, w.title AS week_title,
              s.id AS my_submission_id, s.status AS my_submission_status
       FROM assignments a
       JOIN weeks w ON w.id = a.week_id
       LEFT JOIN submissions s ON s.assignment_id = a.id AND s.submitted_by = $2
       WHERE w.cohort_id = $1
       ORDER BY w.week_number ASC, a.created_at ASC`,
      [req.query.cohortId, user.id]
    );
    return respondSuccess(res, 200, { data: result.rows });
  }

  if (req.method === 'GET' && !id) {
    if (!requireAuth(req, res)) return;
    const { weekId } = req.query;
    if (!weekId) return respondError(res, 400, 'weekId or cohortId is required');
    const result = await pool.query(
      'SELECT * FROM assignments WHERE week_id = $1 ORDER BY created_at ASC',
      [weekId]
    );
    return respondSuccess(res, 200, { data: result.rows });
  }

  if (req.method === 'POST' && !id) {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;

    const { weekId, title, brief, templateUrl, pitchSection } = req.body || {};
    if (!weekId || !title) return respondError(res, 400, 'weekId and title are required');

    const weekResult = await pool.query(
      `SELECT w.id, w.cohort_id, c.chapter_id FROM weeks w JOIN cohorts c ON c.id = w.cohort_id WHERE w.id = $1`,
      [weekId]
    );
    const week = weekResult.rows[0];
    if (!week) return respondError(res, 404, 'Week not found');
    if (!canActOnChapter(admin, week.chapter_id)) {
      return respondError(res, 403, 'You can only add assignments in your own chapter');
    }

    const assignmentId = uuidv4();
    await pool.query(
      `INSERT INTO assignments (id, week_id, title, brief, template_url, pitch_section)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [assignmentId, weekId, title, brief || null, templateUrl || null, pitchSection || null]
    );

    await require('./updates').postUpdate(pool, { type: 'assignment', refId: assignmentId, chapterId: week.chapter_id, cohortId: week.cohort_id, audience: 'cohort', authorId: admin.id,
      data: { title, brief } });

    return respondSuccess(res, 201, { id: assignmentId, weekId, title });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
