const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { randomUUID: uuidv4 } = require('crypto');   // Node's built-in
const L = require('./lessons');
const docview = require('./docview');

// Earlier versions: a member can hand in a new version as often as they like. Before the row is replaced, the version
// it held is kept in submission_versions (once that table exists: database/migrations/submission_versions_v1.sql).
let versionsOn = null;
async function versionsReady(pool) {
  if (versionsOn) return true;
  try { versionsOn = !!(await pool.query("SELECT to_regclass('public.submission_versions') AS t")).rows[0].t; } catch (e) { versionsOn = false; }
  return versionsOn;
}
async function keepVersion(pool, prev) {
  if (!prev || !(await versionsReady(pool))) return;
  try {
    await pool.query('INSERT INTO submission_versions (submission_id, content, file_url, status, handed_in_at) VALUES ($1, $2, $3, $4, $5)',
      [prev.id, prev.content || null, prev.file_url || null, prev.status || null, prev.updated_at || prev.created_at || null]);
  } catch (e) { /* keeping a copy must never stop the new hand-in */ }
}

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
// POST /api/v1/submissions {action:'retract', assignmentId} - take back your own hand-in while it
//                                                 is still unreviewed and the deadline has not passed
async function handle(req, res) {
  const pool = getPool();

  if (req.method === 'POST') {
    const user = requireAuth(req, res);
    if (!user) return;

    // ---- video lessons ----
    const lessonBody = req.body || {};
    if (lessonBody.assignmentId && (lessonBody.action === 'open-lesson' || lessonBody.answers || lessonBody.summary !== undefined) && (await L.ready(pool))) {
      const les = (await pool.query(
        `SELECT a.id, a.title, a.brief, a.kind, a.questions, a.min_words, a.pass_mark, a.auto_mark, a.opens_at, a.due_at, a.watch_minutes, w.cohort_id, c.chapter_id
           FROM assignments a JOIN weeks w ON w.id = a.week_id JOIN cohorts c ON c.id = w.cohort_id WHERE a.id = $1`, [lessonBody.assignmentId])).rows[0];
      if (!les || les.kind !== 'lesson') return respondError(res, 404, 'Lesson not found');
      if (!(await canSubmit(pool, user, les))) return respondError(res, 403, 'You need to be part of this cohort to do this lesson');
      // The Club class runs in order: a lesson opens once the one before it is handed in (see clubGate.js).
      const lockMsg = await require('./clubGate').lockFor(pool, les.id, user);
      if (lockMsg) return respondError(res, 403, lockMsg);
      const isAdminUser = ['chapter_admin', 'super_admin'].includes(user.role);
      if (!isAdminUser && les.opens_at && new Date(les.opens_at).getTime() > Date.now()) return respondError(res, 403, 'This lesson has not opened yet.');
      if (lessonBody.action === 'open-lesson') {
        await pool.query('INSERT INTO lesson_opens (user_id, assignment_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [user.id, les.id]);
        const o = (await pool.query('SELECT first_opened_at FROM lesson_opens WHERE user_id = $1 AND assignment_id = $2', [user.id, les.id])).rows[0];
        return respondSuccess(res, 200, { ok: true, openedAt: o.first_opened_at });
      }
      // They must have given the video time to play: most of its length since they first opened the lesson.
      if (les.watch_minutes > 0 && !isAdminUser) {
        const o = (await pool.query('SELECT first_opened_at FROM lesson_opens WHERE user_id = $1 AND assignment_id = $2', [user.id, les.id])).rows[0];
        if (!o) return respondError(res, 400, 'Open the lesson and watch the video first.');
        const left = les.watch_minutes * 60000 * 0.7 - (Date.now() - new Date(o.first_opened_at).getTime());
        if (left > 0) { const mins = Math.ceil(left / 60000); return respondError(res, 400, `Please finish the video first. You can hand it in in about ${mins} more minute${mins === 1 ? '' : 's'}.`); }
      }
      const m = L.mark(les, lessonBody);
      if (m.problems) return respondSuccess(res, 200, { result: 'fix', problems: m.problems });
      if (m.wrong) return respondSuccess(res, 200, { result: 'try_again', wrong: m.wrong, score: m.score, passMark: les.pass_mark, review: L.review(les, m.answers || (lessonBody && lessonBody.answers)) });
      const late = !!(les.due_at && Date.now() > new Date(les.due_at).getTime());
      const prev = (await pool.query('SELECT id, status, is_late, content, file_url, created_at, updated_at FROM submissions WHERE assignment_id = $1 AND submitted_by = $2', [les.id, user.id])).rows[0];
      // A lesson an admin sent back goes to the review queue when it is handed in again, so the admin
      // sees the new version. Otherwise auto-marked lessons are complete straight away.
      const status = les.auto_mark && !(prev && prev.status === 'needs_revision') ? 'approved' : 'submitted';
      const stored = JSON.stringify({ answers: m.answers, summary: m.summary });
      let isLate = late;
      if (prev) {
        isLate = prev.is_late;    // lateness is decided by the first hand-in: fixing it after feedback does not make an on-time one late
        await keepVersion(pool, prev);
        await pool.query(
          `UPDATE submissions SET content = $1, answers = $2::jsonb, score = $3, is_late = $4, auto_marked = $5, attempts = attempts + 1, status = $6, updated_at = CURRENT_TIMESTAMP WHERE id = $7`,
          [m.content, stored, m.score, isLate, !!les.auto_mark, status, prev.id]);
      } else {
        await pool.query(
          `INSERT INTO submissions (id, assignment_id, submitted_by, content, answers, score, is_late, auto_marked, attempts, status) VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,1,$9)`,
          [uuidv4(), les.id, user.id, m.content, stored, m.score, isLate, !!les.auto_mark, status]);
      }
      return respondSuccess(res, 200, { result: status === 'approved' ? 'complete' : 'submitted', score: m.score, late: isLate, review: L.review(les, m.answers) });
    }

    // Taking a hand-in back: only your own, only before anyone has reviewed it, only before the deadline.
    if ((req.body || {}).action === 'retract') {
      const mine = (await pool.query(
        `SELECT s.id, s.status, a.due_at FROM submissions s JOIN assignments a ON a.id = s.assignment_id
          WHERE s.assignment_id = $1 AND s.submitted_by = $2`, [req.body.assignmentId, user.id])).rows[0];
      if (!mine) return respondError(res, 404, 'There is nothing to take back.');
      if (mine.status !== 'submitted') return respondError(res, 409, 'This hand-in has already been reviewed, so it can no longer be taken back.');
      if (mine.due_at && new Date(mine.due_at) < new Date()) return respondError(res, 409, 'The deadline has passed, so this hand-in can no longer be taken back.');
      // Once the team has looked at it, or there are earlier versions, keep it: taking it back would delete that history.
      const looked = (await pool.query('SELECT 1 FROM reviews WHERE submission_id = $1 LIMIT 1', [mine.id])).rows[0]
        || ((await versionsReady(pool)) && (await pool.query('SELECT 1 FROM submission_versions WHERE submission_id = $1 LIMIT 1', [mine.id])).rows[0]);
      if (looked) return respondError(res, 409, 'This hand-in has earlier versions or feedback, so it can no longer be taken back. Hand in a new version instead.');
      await pool.query('DELETE FROM submissions WHERE id = $1', [mine.id]);
      return respondSuccess(res, 200, { retracted: true });
    }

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
    const taskLock = await require('./clubGate').lockFor(pool, assignmentId, user);
    if (taskLock) return respondError(res, 403, taskLock);

    // One submission per student per assignment: resubmitting updates
    // the existing row and resets it to 'submitted' instead of piling
    // up duplicate rows (and losing the review queue's place for it).
    const existing = await pool.query(
      'SELECT id, content, file_url, status, created_at, updated_at FROM submissions WHERE assignment_id = $1 AND submitted_by = $2',
      [assignmentId, user.id]
    );

    if (existing.rows[0]) {
      await keepVersion(pool, existing.rows[0]);
      await pool.query(
        `UPDATE submissions
         SET content = $1, file_url = COALESCE($2, file_url), status = 'submitted', updated_at = CURRENT_TIMESTAMP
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

  // ---- the class: who has done which lessons (admin) ----
  if (req.method === 'GET' && (req.query.gradebook || req.query.detail)) {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;
    if (!(await L.ready(pool))) return respondSuccess(res, 200, { data: null, setup: false });
    if (req.query.detail) {
      const d = (await pool.query(
        `SELECT s.id, s.status, s.content, s.file_url, s.answers, s.score, s.is_late, s.auto_marked, s.attempts, s.created_at, s.updated_at,
                u.first_name, u.last_name, u.email, a.id AS assignment_id, a.title, a.questions, a.min_words, a.pass_mark, a.due_at, a.kind, c.chapter_id
           FROM submissions s JOIN users u ON u.id = s.submitted_by JOIN assignments a ON a.id = s.assignment_id
           JOIN weeks w ON w.id = a.week_id JOIN cohorts c ON c.id = w.cohort_id WHERE s.id = $1`, [req.query.detail])).rows[0];
      if (!d) return respondError(res, 404, 'Submission not found');
      if (!canActOnChapter(admin, d.chapter_id)) return respondError(res, 403, 'You can only view submissions in your own chapter');
      const reviews = (await pool.query(`SELECT r.comment, r.rubric_scores, r.created_at, u.first_name, u.last_name FROM reviews r JOIN users u ON u.id = r.reviewed_by WHERE r.submission_id = $1 ORDER BY r.created_at DESC`, [d.id])).rows;
      // The latest mark given (out of 5 for a lesson's written answer, out of 10 for an assignment), so the form can show it.
      const marked = reviews.find(r => r.rubric_scores && r.rubric_scores.mark !== undefined && r.rubric_scores.mark !== null);
      const versions = (await versionsReady(pool))
        ? (await pool.query('SELECT content, file_url, status, handed_in_at FROM submission_versions WHERE submission_id = $1 ORDER BY created_at DESC', [d.id])).rows : [];
      return respondSuccess(res, 200, { data: { ...d, reviews, versions, mark: marked ? Number(marked.rubric_scores.mark) : null, markOutOf: d.kind === 'lesson' ? 5 : 10 } });
    }
    const co = (await pool.query('SELECT id, name, chapter_id FROM cohorts WHERE id = $1', [req.query.cohortId])).rows[0];
    if (!co) return respondError(res, 404, 'Cohort not found');
    if (!canActOnChapter(admin, co.chapter_id)) return respondError(res, 403, 'You can only view your own chapter');
    const students = (await pool.query(
      `SELECT u.id, u.first_name, u.last_name, u.email FROM memberships m JOIN users u ON u.id = m.user_id
        WHERE m.cohort_id = $1 AND m.status IN ('admitted', 'graduated') ORDER BY u.first_name, u.last_name`, [co.id])).rows;
    const items = (await pool.query(
      `SELECT a.id, a.title, a.kind, a.due_at, a.opens_at, w.week_number FROM assignments a JOIN weeks w ON w.id = a.week_id
        WHERE w.cohort_id = $1 ORDER BY w.week_number ASC, a.created_at ASC`, [co.id])).rows;
    const subs = (await pool.query(
      `SELECT s.id, s.assignment_id, s.submitted_by, s.status, s.is_late, s.score, s.auto_marked FROM submissions s
         JOIN assignments a ON a.id = s.assignment_id JOIN weeks w ON w.id = a.week_id WHERE w.cohort_id = $1`, [co.id])).rows;
    const cell = {}; subs.forEach(s => { cell[`${s.submitted_by}:${s.assignment_id}`] = s; });
    const now = Date.now();
    const rows = students.map(st => {
      const cells = items.map(it => { const s = cell[`${st.id}:${it.id}`]; return s ? { id: s.id, status: s.status, late: s.is_late, score: s.score, auto: s.auto_marked } : null; });
      const done = cells.filter(c => c && c.status === 'approved').length;
      const overdue = items.filter((it, i) => !(cells[i] && cells[i].status === 'approved') && it.due_at && new Date(it.due_at).getTime() < now).length;
      return { id: st.id, name: `${st.first_name} ${st.last_name}`.trim(), email: st.email, cells, done, overdue };
    });
    return respondSuccess(res, 200, { data: { cohort: co.name, items, students: rows } });
  }

  // GET /api/v1/submissions?preview=<submissionId> - admin: read the handed-in file inside the hub
  if (req.method === 'GET' && req.query.preview) {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;
    const row = (await pool.query(
      `SELECT s.file_url, c.chapter_id FROM submissions s JOIN assignments a ON a.id = s.assignment_id
         JOIN weeks w ON w.id = a.week_id JOIN cohorts c ON c.id = w.cohort_id WHERE s.id = $1`, [req.query.preview])).rows[0];
    if (!row) return respondError(res, 404, 'Submission not found');
    if (!canActOnChapter(admin, row.chapter_id)) return respondError(res, 403, 'You can only view submissions in your own chapter');
    if (!row.file_url) return respondError(res, 404, 'No file was handed in');
    return respondSuccess(res, 200, { data: await docview.preview(row.file_url) });
  }

  if (req.method === 'GET' && req.query.queue) {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;

    // super_admin sees every chapter's queue; chapter_admin sees only
    // their own chapter's, via the same chapter_id filter the rest of
    // the admin console already uses.
    const chapterFilter = admin.role === 'super_admin' ? null : admin.chapterId;
    const withVersions = await versionsReady(pool);
    const result = await pool.query(
      `SELECT s.id, s.content, s.file_url, s.status, s.created_at, s.updated_at,
              ${withVersions ? `(SELECT COALESCE(json_agg(json_build_object('content', v.content, 'file_url', v.file_url, 'status', v.status, 'handed_in_at', v.handed_in_at) ORDER BY v.created_at DESC), '[]'::json)
                 FROM submission_versions v WHERE v.submission_id = s.id) AS versions,` : ''}
              (s.updated_at > s.created_at + interval '1 minute'
                OR EXISTS (SELECT 1 FROM reviews r WHERE r.submission_id = s.id)
                ${withVersions ? 'OR EXISTS (SELECT 1 FROM submission_versions v WHERE v.submission_id = s.id)' : ''}) AS resubmitted,
              u.id AS student_id, u.first_name, u.last_name,
              a.id AS assignment_id, a.title AS assignment_title, a.kind,
              w.week_number, w.title AS week_title,
              c.chapter_id
       FROM submissions s
       JOIN users u ON u.id = s.submitted_by
       JOIN assignments a ON a.id = s.assignment_id
       JOIN weeks w ON w.id = a.week_id
       JOIN cohorts c ON c.id = w.cohort_id
       WHERE s.status IN ('submitted', 'in_review')
         AND ($1::uuid IS NULL OR c.chapter_id = $1)
       ORDER BY COALESCE(s.updated_at, s.created_at) ASC`,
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
