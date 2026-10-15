const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireRole, canActOnChapter } = require('./access');

const RUBRIC_CRITERIA = ['Clarity', 'Completeness', 'Effort'];
const DECISION_STATUSES = ['approved', 'needs_revision'];

async function loadSubmissionWithChapter(pool, submissionId) {
  const result = await pool.query(
    `SELECT s.id, s.status, c.chapter_id
     FROM submissions s
     JOIN assignments a ON a.id = s.assignment_id
     JOIN weeks w ON w.id = a.week_id
     JOIN cohorts c ON c.id = w.cohort_id
     WHERE s.id = $1`,
    [submissionId]
  );
  return result.rows[0];
}

// POST /api/v1/reviews - an admin's decision on a submission (approve or
//                         send back for revision), with a rubric score
//                         and one comment. Resolves the item out of the
//                         review queue by updating the submission's
//                         status; `reviewed_by` just happens to be an
//                         admin today so peer/mentor review can reuse
//                         this same table and endpoint later.
// GET  /api/v1/reviews?submissionId=... - review history for one submission
async function handle(req, res) {
  const pool = getPool();

  if (req.method === 'POST') {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;

    const { submissionId, status, comment, rubricScores } = req.body || {};
    if (!submissionId) return respondError(res, 400, 'submissionId is required');
    if (!DECISION_STATUSES.includes(status)) {
      return respondError(res, 400, `status must be one of: ${DECISION_STATUSES.join(', ')}`);
    }

    const submission = await loadSubmissionWithChapter(pool, submissionId);
    if (!submission) return respondError(res, 404, 'Submission not found');
    if (!canActOnChapter(admin, submission.chapter_id)) {
      return respondError(res, 403, 'You can only review submissions in your own chapter');
    }

    await pool.query(
      `INSERT INTO reviews (submission_id, reviewed_by, rubric_scores, comment)
       VALUES ($1, $2, $3, $4)`,
      [submissionId, admin.id, rubricScores ? JSON.stringify(rubricScores) : null, comment || null]
    );
    await pool.query(
      `UPDATE submissions SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
      [status, submissionId]
    );

    return respondSuccess(res, 201, { submissionId, status, comment: comment || null, rubricScores: rubricScores || null });
  }

  if (req.method === 'GET') {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;

    const { submissionId } = req.query;
    if (!submissionId) return respondError(res, 400, 'submissionId is required');

    const submission = await loadSubmissionWithChapter(pool, submissionId);
    if (!submission) return respondError(res, 404, 'Submission not found');
    if (!canActOnChapter(admin, submission.chapter_id)) {
      return respondError(res, 403, 'You can only view reviews in your own chapter');
    }

    const result = await pool.query(
      `SELECT r.id, r.rubric_scores, r.comment, r.created_at, u.first_name, u.last_name
       FROM reviews r JOIN users u ON u.id = r.reviewed_by
       WHERE r.submission_id = $1
       ORDER BY r.created_at DESC`,
      [submissionId]
    );
    return respondSuccess(res, 200, { data: result.rows });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle, RUBRIC_CRITERIA };
