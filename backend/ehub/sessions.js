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

// The registration link column (database/migrations/sessions_registration_v1.sql). Until it exists, the link is not saved.
let regOn = null;
async function regReady(pool) {
  if (regOn) return true;
  try { regOn = (await pool.query(`SELECT 1 FROM information_schema.columns WHERE table_name = 'sessions' AND column_name = 'registration_url'`)).rows.length > 0; } catch (e) { regOn = false; }
  return regOn;
}
const linkOk = (v) => !v || (/^https?:\/\/[^\s<>"']+$/i.test(v) && v.length <= 500);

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

    // chapterId path with all=1: the Events page for everyone. Every class is listed, so people can see the whole programme.
    // Open ones (webinars) can be joined; cohort-only ones (masterclasses) are shown as "Cohort only", without the meeting link.
    if (req.query.all) {
      const rows = await pool.query(
        `SELECT s.id, s.week_id, s.chapter_id, s.cohort_id, s.format, s.scope, s.title, s.starts_at, s.ends_at, s.location,
                CASE WHEN s.scope = 'network' THEN s.meeting_link END AS meeting_link,
                CASE WHEN s.scope = 'network' THEN s.recording_url END AS recording_url,
                ${(await regReady(pool)) ? 's.registration_url,' : ''}
                (s.scope <> 'network') AS locked,
                w.week_number, w.title AS week_title,
                CASE WHEN s.scope = 'network' THEN r.status END AS my_rsvp_status, (a.user_id IS NOT NULL) AS my_checked_in
         FROM sessions s
         JOIN weeks w ON w.id = s.week_id
         JOIN cohorts c ON c.id = w.cohort_id
         LEFT JOIN rsvps r ON r.session_id = s.id AND r.user_id = $2
         LEFT JOIN attendance a ON a.session_id = s.id AND a.user_id = $2
         WHERE s.chapter_id = $1 AND (s.scope = 'network' OR c.kind = 'program')
         ORDER BY s.starts_at ASC`,
        [chapterId, user.id]
      );
      return respondSuccess(res, 200, { data: rows.rows });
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

  // ---- Admin: edit or remove a session ----
  // POST {action:'update', id, title?, startsAt?, endsAt?, location?, meetingLink?, recordingUrl?}   /   POST {action:'delete', id}
  if (req.method === 'POST' && !id && ['update', 'delete'].includes((req.body || {}).action)) {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;
    const b = req.body || {};
    if (!/^[0-9a-f-]{36}$/i.test(String(b.id || ''))) return respondError(res, 400, 'Which session?');
    const ses = (await pool.query('SELECT id, chapter_id FROM sessions WHERE id = $1', [b.id])).rows[0];
    if (!ses) return respondError(res, 404, 'Session not found');
    if (!canActOnChapter(admin, ses.chapter_id)) return respondError(res, 403, 'You can only change sessions in your own chapter');
    if (b.action === 'delete') {
      // Its RSVPs and check-ins go with it (they cannot exist without the session).
      await pool.query('DELETE FROM sessions WHERE id = $1', [ses.id]);
      return respondSuccess(res, 200, { ok: true });
    }
    const sets = [], params = [];
    const put = (col, val) => { params.push(val); sets.push(`${col} = $${params.length}`); };
    if ('title' in b) { const t = String(b.title || '').trim(); if (!t) return respondError(res, 400, 'A session needs a title.'); if (t.length > 200) return respondError(res, 400, 'Keep the title under 200 characters.'); put('title', t); }
    if ('startsAt' in b) { const d = new Date(b.startsAt); if (isNaN(d)) return respondError(res, 400, 'That start time is not valid.'); put('starts_at', d.toISOString()); }
    if ('endsAt' in b) { if (!b.endsAt) put('ends_at', null); else { const d = new Date(b.endsAt); if (isNaN(d)) return respondError(res, 400, 'That end time is not valid.'); put('ends_at', d.toISOString()); } }
    if ('location' in b) { const l = String(b.location || '').trim(); if (l.length > 200) return respondError(res, 400, 'Keep the location under 200 characters.'); put('location', l || null); }
    const linkCols = [['meetingLink', 'meeting_link', 'meeting link'], ['recordingUrl', 'recording_url', 'recording link']];
    if (await regReady(pool)) linkCols.push(['registrationUrl', 'registration_url', 'registration link']);
    else if (b.registrationUrl) return respondError(res, 503, 'Registration links are not switched on yet. Run the Setup check ("Fix it for me") in the classic admin, then try again.');
    for (const [key, col, label] of linkCols) {
      if (!(key in b)) continue;
      const v = String(b[key] || '').trim();
      if (v && (!/^https?:\/\/[^\s<>"']+$/i.test(v) || v.length > 500)) return respondError(res, 400, `That ${label} does not look right. It should start with https://`);
      put(col, v || null);
    }
    if ('scope' in b) { if (!['chapter', 'network'].includes(b.scope)) return respondError(res, 400, 'Pick cohort only or open to everyone.'); put('scope', b.scope); }
    if ('weekId' in b) {
      // Move the session to another week of the same cohort (its RSVPs and check-ins go with it).
      if (!/^[0-9a-f-]{36}$/i.test(String(b.weekId || ''))) return respondError(res, 400, 'Which week?');
      const target = (await pool.query('SELECT w.id FROM weeks w WHERE w.id = $1 AND w.cohort_id = (SELECT w2.cohort_id FROM sessions s JOIN weeks w2 ON w2.id = s.week_id WHERE s.id = $2)', [b.weekId, ses.id])).rows[0];
      if (!target) return respondError(res, 400, "That week is not in this session's cohort.");
      put('week_id', target.id);
    }
    if (!sets.length) return respondError(res, 400, 'Nothing to change.');
    params.push(ses.id);
    const r = await pool.query(`UPDATE sessions SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`, params);
    return respondSuccess(res, 200, { data: r.rows[0] });
  }

  if (req.method === 'POST' && !id) {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;

    const { weekId, title, startsAt, endsAt, location, meetingLink, scope, registrationUrl } = req.body || {};
    if (scope && !['chapter', 'network'].includes(scope)) return respondError(res, 400, 'Pick cohort only or open to everyone.');
    const reg = String(registrationUrl || '').trim();
    if (!linkOk(reg)) return respondError(res, 400, 'That registration link does not look right. It should start with https://');
    if (reg && !(await regReady(pool))) return respondError(res, 503, 'Registration links are not switched on yet. Run the Setup check ("Fix it for me") in the classic admin, then try again.');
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
    if (reg) await pool.query('UPDATE sessions SET registration_url = $1 WHERE id = $2', [reg, sessionId]);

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
