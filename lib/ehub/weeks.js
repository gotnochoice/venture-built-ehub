const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');

// GET /api/v1/weeks?cohortId=...  - the 12-week roadmap for a cohort
// GET /api/v1/weeks/:id           - a single week's detail (prep material, etc.)
async function handle(req, res, { id }) {
  const pool = getPool();

  if (req.method === 'GET' && !id) {
    if (!requireAuth(req, res)) return;
    const { cohortId } = req.query;
    if (!cohortId) return respondError(res, 400, 'cohortId is required');

    const result = await pool.query(
      `SELECT id, cohort_id, week_number, title, format, prep_material, created_at
       FROM weeks WHERE cohort_id = $1 ORDER BY week_number ASC`,
      [cohortId]
    );
    return respondSuccess(res, 200, { data: result.rows });
  }

  if (req.method === 'GET' && id) {
    const user = requireAuth(req, res);
    if (!user) return;
    const result = await pool.query('SELECT * FROM weeks WHERE id = $1', [id]);
    const week = result.rows[0];
    if (!week) return respondError(res, 404, 'Week not found');

    // Left-joined so an assignment with no submission from this user
    // still comes back (my_submission_* is just null).
    const assignments = await pool.query(
      `SELECT a.*, s.id AS my_submission_id, s.status AS my_submission_status,
              s.content AS my_submission_content, s.file_url AS my_submission_file_url
       FROM assignments a
       LEFT JOIN submissions s ON s.assignment_id = a.id AND s.submitted_by = $2
       WHERE a.week_id = $1`,
      [id, user.id]
    );
    // Left-joined so a session with no RSVP from this user still comes
    // back (my_rsvp_status is just null), instead of being left out.
    const sessions = await pool.query(
      `SELECT s.*, r.status AS my_rsvp_status
       FROM sessions s
       LEFT JOIN rsvps r ON r.session_id = s.id AND r.user_id = $2
       WHERE s.week_id = $1
       ORDER BY s.starts_at ASC`,
      [id, user.id]
    );

    return respondSuccess(res, 200, { data: { ...week, assignments: assignments.rows, sessions: sessions.rows } });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
