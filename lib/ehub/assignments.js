const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { v4: uuidv4 } = require('uuid');

// GET  /api/v1/assignments?weekId=...  - list assignments for a week
// POST /api/v1/assignments             - create an assignment for a week (chapter_admin of that chapter, or super_admin)
async function handle(req, res, { id }) {
  const pool = getPool();

  if (req.method === 'GET' && !id) {
    if (!requireAuth(req, res)) return;
    const { weekId } = req.query;
    if (!weekId) return respondError(res, 400, 'weekId is required');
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
      `SELECT w.id, c.chapter_id FROM weeks w JOIN cohorts c ON c.id = w.cohort_id WHERE w.id = $1`,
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

    return respondSuccess(res, 201, { id: assignmentId, weekId, title });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
