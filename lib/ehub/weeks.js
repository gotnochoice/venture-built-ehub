const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');

// GET /api/v1/weeks?cohortId=...  - the 12-week roadmap for a cohort
// GET /api/v1/weeks?id=...        - a single week's detail (prep material, etc.)
//
// Deliberately a query param rather than a /:id path segment - a
// deployed instance of this app was observed never invoking this
// function at all for URL shapes with anything past the resource
// name in the path (Vercel's routing swallowed it before our code
// ever ran), so every lookup here travels as a query string instead.
async function handle(req, res) {
  const pool = getPool();
  const { id } = req.query;

  if (req.method === 'GET' && !id) {
    const user = requireAuth(req, res);
    if (!user) return;
    const { cohortId } = req.query;
    if (!cohortId) return respondError(res, 400, 'cohortId is required');

    if (!['chapter_admin', 'super_admin'].includes(user.role)) {
      const membership = await pool.query(
        `SELECT 1 FROM memberships WHERE cohort_id = $1 AND user_id = $2 AND status = ANY($3)`,
        [cohortId, user.id, ['admitted', 'graduated']]
      );
      if (membership.rows.length === 0) {
        return respondError(res, 403, 'You are not a member of this cohort');
      }
    }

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
    if (!['chapter_admin', 'super_admin'].includes(user.role)) {
      const gate = await require('./cohortob').ideaGate(pool, user.id, week.cohort_id, week.week_number);
      if (gate) return res.status(403).json({ error: gate.message, ideaRequired: true });
    }

    // Left-joined so an assignment with no submission from this user
    // still comes back (my_submission_* is just null).
    // The lateral join grabs only the single most recent review per
    // submission (a resubmission can rack up more than one over time),
    // so students see the feedback that applies to their current
    // status instead of a stale earlier round.
    const lessonsOn = await require('./lessons').ready(pool);
    const assignments = await pool.query(
      `SELECT a.*, s.id AS my_submission_id, s.status AS my_submission_status,
              s.content AS my_submission_content, s.file_url AS my_submission_file_url,
              ${lessonsOn ? 's.answers AS my_submission_answers, s.score AS my_score, s.is_late AS my_is_late, s.auto_marked AS my_auto_marked, (SELECT first_opened_at FROM lesson_opens lo WHERE lo.assignment_id = a.id AND lo.user_id = $2) AS my_opened_at,' : ''}
              r.comment AS my_review_comment, r.rubric_scores AS my_review_rubric
       FROM assignments a
       LEFT JOIN submissions s ON s.assignment_id = a.id AND s.submitted_by = $2
       LEFT JOIN LATERAL (
         SELECT comment, rubric_scores FROM reviews
         WHERE submission_id = s.id ORDER BY created_at DESC LIMIT 1
       ) r ON s.id IS NOT NULL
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

    return respondSuccess(res, 200, { data: { ...week, assignments: assignments.rows.map(a => require('./lessons').publicAssignment(a.kind === 'lesson' && a.my_submission_answers && a.my_submission_answers.answers ? { ...a, my_review: require('./lessons').review(a, a.my_submission_answers.answers) } : a, { admin: ['chapter_admin', 'super_admin'].includes(user.role) })), sessions: sessions.rows } });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
