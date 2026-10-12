const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { v4: uuidv4 } = require('uuid');

// GET  /api/v1/sessions?weekId=...  - list sessions for a week
// POST /api/v1/sessions             - create a session for a week (chapter_admin of that chapter, or super_admin)
async function handle(req, res, { id }) {
  const pool = getPool();

  if (req.method === 'GET' && !id) {
    if (!requireAuth(req, res)) return;
    const { weekId } = req.query;
    if (!weekId) return respondError(res, 400, 'weekId is required');
    const result = await pool.query(
      'SELECT * FROM sessions WHERE week_id = $1 ORDER BY starts_at ASC',
      [weekId]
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

    return respondSuccess(res, 201, {
      id: sessionId, weekId, title, startsAt, endsAt: endsAt || null,
      location: location || null, meetingLink: meetingLink || null, scope: sessionScope,
    });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
