const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { randomUUID: uuidv4 } = require('crypto');   // Node's built-in

// Same chapter/cohort-membership rule as RSVPs: an admin scoped to
// the assignment's chapter can act on it; otherwise you need to be
// an admitted member of the cohort that assignment's week belongs to.
async function canSubmit(pool, user, assignment) {
  if (['chapter_admin', 'super_admin'].includes(user.role) && canActOnChapter(user, assignment.chapter_id)) {
    return true;
  }
  const membership = await pool.query(
    'SELECT 1 FROM memberships WHERE cohort_id = $1 AND user_id = $2 AND status = $3',
    [assignment.cohort_id, user.id, 'admitted']
  );
  return membership.rows.length > 0;
}

// POST /api/v1/submissions                    - submit (or resubmit) for an assignment
// GET  /api/v1/submissions?assignmentId=...    - admin: every submission for one assignment
// GET  /api/v1/submissions?queue=1             - admin: the review queue - every submitted/
//                                                 in_review submission in the admin's chapter(s),
//                                                 oldest first, across every assignment and week
async function handle(req, res) {
  const pool = getPool();

  if (req.method === 'POST') {
    const user = requireAuth(req, res);
    if (!user) return;

    const { assignmentId, content, fileUrl } = req.body || {};
    // An uploaded file is one we stored ourselves (the upload goes through /api/upload). Anything else,
    // such as a "javascript:" address, could run code in a reviewer's browser when they click it.
    if (fileUrl && !(typeof fileUrl === 'string' && fileUrl.length <= 500 && /^https:\/\/[a-z0-9.-]+\.public\.blob\.vercel-storage\.com\//i.test(fileUrl))) {
      return respondError(res, 400, 'Please upload the file through the hub.');
    }
    if (!assignmentId) return respondError(res, 400, 'assignmentId is required');
    if (!content && !fileUrl) return respondError(res, 400, 'Add some text or upload a file.');

    const assignmentResult = await pool.query(
      `SELECT a.id, w.cohort_id, c.chapter_id
       FROM assignments a JOIN weeks w ON w.id = a.week_id JOIN cohorts c ON c.id = w.cohort_id
       WHERE a.id = $1`,
      [assignmentId]
    );
    const assignment = assignmentResult.rows[0];
    if (!assignment) return respondError(res, 404, 'Assignment not found');

    const allowed = await canSubmit(pool, user, assignment);
    if (!allowed) {
      return respondError(res, 403, 'You need to be part of this cohort to submit this assignment');
    }

    // One submission per student per assignment: resubmitting updates
    // the existing row and resets it to 'submitted' instead of piling
    // up duplicate rows (and losing the review queue's place for it).
    const existing = await pool.query(
      'SELECT id FROM submissions WHERE assignment_id = $1 AND submitted_by = $2',
      [assignmentId, user.id]
    );

    if (existing.rows[0]) {
      await pool.query(
        `UPDATE submissions
         SET content = $1, file_url = $2, status = 'submitted', updated_at = CURRENT_TIMESTAMP
         WHERE id = $3`,
        [content || null, fileUrl || null, existing.rows[0].id]
      );
      return respondSuccess(res, 200, { id: existing.rows[0].id, status: 'submitted' });
    }

    const submissionId = uuidv4();
    await pool.query(
      'INSERT INTO submissions (id, assignment_id, submitted_by, content, file_url) VALUES ($1, $2, $3, $4, $5)',
      [submissionId, assignmentId, user.id, content || null, fileUrl || null]
    );
    return respondSuccess(res, 201, { id: submissionId, status: 'submitted' });
  }

  if (req.method === 'GET' && req.query.queue) {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;

    // super_admin sees every chapter's queue; chapter_admin sees only
    // their own chapter's, via the same chapter_id filter the rest of
    // the admin console already uses.
    const chapterFilter = admin.role === 'super_admin' ? null : admin.chapterId;
    const result = await pool.query(
      `SELECT s.id, s.content, s.file_url, s.status, s.created_at,
              u.id AS student_id, u.first_name, u.last_name,
              a.id AS assignment_id, a.title AS assignment_title,
              w.week_number, w.title AS week_title,
              c.chapter_id
       FROM submissions s
       JOIN users u ON u.id = s.submitted_by
       JOIN assignments a ON a.id = s.assignment_id
       JOIN weeks w ON w.id = a.week_id
       JOIN cohorts c ON c.id = w.cohort_id
       WHERE s.status IN ('submitted', 'in_review')
         AND ($1::uuid IS NULL OR c.chapter_id = $1)
       ORDER BY s.created_at ASC`,
      [chapterFilter]
    );
    return respondSuccess(res, 200, { data: result.rows });
  }

  if (req.method === 'GET') {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;

    const { assignmentId } = req.query;
    if (!assignmentId) return respondError(res, 400, 'assignmentId or queue is required');

    const assignmentResult = await pool.query(
      `SELECT c.chapter_id
       FROM assignments a JOIN weeks w ON w.id = a.week_id JOIN cohorts c ON c.id = w.cohort_id
       WHERE a.id = $1`,
      [assignmentId]
    );
    const assignment = assignmentResult.rows[0];
    if (!assignment) return respondError(res, 404, 'Assignment not found');
    if (!canActOnChapter(admin, assignment.chapter_id)) {
      return respondError(res, 403, 'You can only view submissions in your own chapter');
    }

    const result = await pool.query(
      `SELECT s.id, s.content, s.file_url, s.status, s.created_at, s.updated_at,
              u.first_name, u.last_name, u.email
       FROM submissions s JOIN users u ON u.id = s.submitted_by
       WHERE s.assignment_id = $1
       ORDER BY s.created_at DESC`,
      [assignmentId]
    );
    return respondSuccess(res, 200, { data: result.rows });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
