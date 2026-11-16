const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { randomUUID: uuidv4 } = require('crypto');   // Node's built-in
const { postUpdate } = require('./updates');

// GET  /api/v1/sessions?weekId=...                 - list sessions for one week
// GET  /api/v1/sessions?cohortId=...                - every session across all weeks of a cohort
//                                                      (a cohort member's full calendar: masterclasses + webinars)
// GET  /api/v1/sessions?chapterId=...&scope=network - every webinar open to the whole chapter
//                                                      (a community member's calendar: webinars only, no masterclasses)
// POST /api/v1/sessions                             - create a session for a week (chapter_admin of that chapter, or super_admin)
// Private meeting links and recordings belong to the cohort's members and its admins.
async function canSeeCohort(pool, user, cohortId) {
  if (!/^[0-9a-f-]{36}$/i.test(String(cohortId || ''))) return false;
  const c = await pool.query('SELECT chapter_id FROM cohorts WHERE id = $1', [cohortId]);
  if (!c.rows[0]) return false;
  if (['chapter_admin', 'super_admin'].includes(user.role) && canActOnChapter(user, c.rows[0].chapter_id)) return true;
  const m = await pool.query(
    `SELECT 1 FROM memberships WHERE cohort_id = $1 AND user_id = $2 AND status = ANY($3) LIMIT 1`,
    [cohortId, user.id, ['admitted', 'graduated']]
  );
  return m.rows.length > 0;
}

async function handle(req, res, { id }) {
  const pool = getPool();

  if (req.method === 'GET' && !id) {
    const user = requireAuth(req, res);
    if (!user) return;
    const { weekId, cohortId, chapterId, scope } = req.query;
    if (!weekId && !cohortId && !chapterId) {
      return respondError(res, 400, 'weekId, cohortId, or chapterId is required');
    }

    if (weekId) {
      if (!/^[0-9a-f-]{36}$/i.test(String(weekId))) return respondError(res, 400, 'Invalid weekId');
      const w = await pool.query('SELECT cohort_id FROM weeks WHERE id = $1', [weekId]);
      if (!w.rows[0] || !(await canSeeCohort(pool, user, w.rows[0].cohort_id))) return respondError(res, 403, 'Only members of this cohort can see its sessions.');
      const result = await pool.query(
        `SELECT s.*, r.status AS my_rsvp_status, (a.user_id IS NOT NULL) AS my_checked_in
         FROM sessions s
         LEFT JOIN rsvps r ON r.session_id = s.id AND r.user_id = $2
         LEFT JOIN attendance a ON a.session_id = s.id AND a.user_id = $2
         WHERE s.week_id = $1
         ORDER BY s.starts_at ASC`,
        [weekId, user.id]
      );
      return respondSuccess(res, 200, { data: result.rows });
    }

    if (cohortId) {
      if (!(await canSeeCohort(pool, user, cohortId))) return respondError(res, 403, 'Only members of this cohort can see its sessions.');
      const result = await pool.query(
        `SELECT s.*, w.week_number, w.title AS week_title, r.status AS my_rsvp_status, (a.user_id IS NOT NULL) AS my_checked_in
         FROM sessions s
         JOIN weeks w ON w.id = s.week_id
         LEFT JOIN rsvps r ON r.session_id = s.id AND r.user_id = $2
         LEFT JOIN attendance a ON a.session_id = s.id AND a.user_id = $2
         WHERE w.cohort_id = $1
         ORDER BY s.starts_at ASC`,
        [cohortId, user.id]
      );
      return respondSuccess(res, 200, { data: result.rows });
    }

    // chapterId path: for community members (no cohort of their own),
    // only ever returns network-scope sessions - the masterclasses
    // stay invisible to them regardless of what scope is requested.
    const result = await pool.query(
      `SELECT s.*, w.week_number, w.title AS week_title, r.status AS my_rsvp_status, (a.user_id IS NOT NULL) AS my_checked_in
       FROM sessions s
       JOIN weeks w ON w.id = s.week_id
       LEFT JOIN rsvps r ON r.session_id = s.id AND r.user_id = $2
       LEFT JOIN attendance a ON a.session_id = s.id AND a.user_id = $2
       WHERE s.chapter_id = $1 AND s.scope = 'network'
       ORDER BY s.starts_at ASC`,
      [chapterId, user.id]
    );
    return respondSuccess(res, 200, { data: result.rows });
  }

  if (req.method === 'POST' && !id) {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;

    const { weekId, title, startsAt, endsAt, location, meetingLink, scope } = req.body || {};
    if (!weekId || !title || !startsAt) {
      return respondError(res, 400, 'weekId, title, and startsAt are required');
    }

    const weekResult = await pool.query(
      `SELECT w.id, w.format, w.cohort_id, c.chapter_id
       FROM weeks w JOIN cohorts c ON c.id = w.cohort_id
       WHERE w.id = $1`,
      [weekId]
    );
    const week = weekResult.rows[0];
    if (!week) return respondError(res, 404, 'Week not found');
    if (!canActOnChapter(admin, week.chapter_id)) {
      return respondError(res, 403, 'You can only add sessions in your own chapter');
    }

    // Masterclasses default to in-person/chapter scope, webinars default
    // to network scope (open to the whole community), per the spec.
    // An explicit `scope` in the request always wins.
    const sessionScope = scope || (week.format === 'webinar' ? 'network' : 'chapter');
    const sessionId = uuidv4();
    await pool.query(
      `INSERT INTO sessions
        (id, week_id, chapter_id, cohort_id, format, scope, title, starts_at, ends_at, location, meeting_link)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [sessionId, weekId, week.chapter_id, week.cohort_id, week.format, sessionScope,
       title, startsAt, endsAt || null, location || null, meetingLink || null]
    );

    // A catchy "new session" post and email: to the whole chapter for an open webinar, otherwise to that cohort only.
    await postUpdate(pool, { type: 'session', refId: sessionId, chapterId: week.chapter_id, authorId: admin.id,
      cohortId: sessionScope === 'network' ? null : week.cohort_id, audience: sessionScope === 'network' ? 'all' : 'cohort',
      data: { title, startsAt, location } });

    return respondSuccess(res, 201, {
      id: sessionId, weekId, title, startsAt, endsAt: endsAt || null,
      location: location || null, meetingLink: meetingLink || null, scope: sessionScope,
    });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
