const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const crypto = require('crypto');

// The check-in code on the admin's QR changes every 90 seconds. A member can only check in to a cohort-only (in person) session
// with a code that is current (or from the window before), so it has to be scanned from the screen at the session: a saved
// photo of the QR, or a link passed round a group chat, stops working within about three minutes.
const CODE_WINDOW_MS = 90 * 1000;
const codeSecret = () => (process.env.JWT_SECRET || 'dev-secret') + ':checkin-code';
function codeFor(sessionId, offset = 0) {
  const w = Math.floor(Date.now() / CODE_WINDOW_MS) + offset;
  return crypto.createHmac('sha256', codeSecret()).update(String(sessionId) + ':' + w).digest('base64url').slice(0, 14);
}
function codeValid(sessionId, code) {
  if (typeof code !== 'string' || code.length !== 14) return false;
  return [0, -1].some(o => { const want = Buffer.from(codeFor(sessionId, o)), got = Buffer.from(code); return want.length === got.length && crypto.timingSafeEqual(want, got); });
}

// POST /api/v1/attendance {sessionId}      - check yourself in (what scanning
//                                             the session's QR code does)
// GET  /api/v1/attendance?sessionId=...    - admin: who's checked in
async function handle(req, res) {
  const pool = getPool();

  // Admin: mark someone present (or take it back), for people who could not scan.
  if (req.method === 'POST' && (req.body || {}).action === 'mark') {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;
    const { sessionId, userId, present } = req.body;
    if (!sessionId || !userId) return respondError(res, 400, 'sessionId and userId are required');
    const sess = (await pool.query('SELECT id, chapter_id, cohort_id, week_id FROM sessions WHERE id = $1', [sessionId])).rows[0];
    if (!sess) return respondError(res, 404, 'Session not found');
    const cohortId = sess.cohort_id || (sess.week_id ? (await pool.query('SELECT cohort_id FROM weeks WHERE id = $1', [sess.week_id])).rows[0]?.cohort_id : null);
    const co = cohortId ? (await pool.query('SELECT chapter_id FROM cohorts WHERE id = $1', [cohortId])).rows[0] : null;
    const chapterId = (co && co.chapter_id) || sess.chapter_id;
    if (chapterId && !canActOnChapter(admin, chapterId)) return respondError(res, 403, 'You can only change attendance in your own chapter');
    if (cohortId) {
      const inCohort = (await pool.query(`SELECT 1 FROM memberships WHERE cohort_id = $1 AND user_id = $2 AND status IN ('admitted', 'graduated')`, [cohortId, userId])).rows[0];
      if (!inCohort) return respondError(res, 400, 'That person is not in this cohort.');
    }
    if (present === false) await pool.query('DELETE FROM attendance WHERE session_id = $1 AND user_id = $2', [sessionId, userId]);
    else await pool.query('INSERT INTO attendance (session_id, user_id) VALUES ($1, $2) ON CONFLICT (session_id, user_id) DO NOTHING', [sessionId, userId]);
    return respondSuccess(res, 200, { data: { ok: true } });
  }

  // Admin: open check-in for a session right now (for example a class that runs late, or a make-up), or close it again.
  //   POST {action:'open', sessionId, minutes?}   - open for the next N minutes (default 120, up to 24 hours)
  //   POST {action:'close', sessionId}
  // Kept in hub_settings, so it needs no new table.
  if (req.method === 'POST' && ['open', 'close'].includes((req.body || {}).action)) {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;
    const { sessionId, minutes } = req.body;
    if (!/^[0-9a-f-]{36}$/i.test(String(sessionId || ''))) return respondError(res, 400, 'Which session?');
    const sess = (await pool.query('SELECT id, chapter_id, cohort_id, week_id FROM sessions WHERE id = $1', [sessionId])).rows[0];
    if (!sess) return respondError(res, 404, 'Session not found');
    const cohortId = sess.cohort_id || (sess.week_id ? (await pool.query('SELECT cohort_id FROM weeks WHERE id = $1', [sess.week_id])).rows[0]?.cohort_id : null);
    const co = cohortId ? (await pool.query('SELECT chapter_id FROM cohorts WHERE id = $1', [cohortId])).rows[0] : null;
    const chapterId = (co && co.chapter_id) || sess.chapter_id;
    if (chapterId && !canActOnChapter(admin, chapterId)) return respondError(res, 403, 'You can only change attendance in your own chapter');
    const key = 'checkin_open_' + sessionId;
    if (req.body.action === 'close') {
      await pool.query('DELETE FROM hub_settings WHERE key = $1', [key]);
      return respondSuccess(res, 200, { data: { open: false } });
    }
    const mins = Math.min(Math.max(Math.round(Number(minutes) || 120), 5), 24 * 60);
    const until = new Date(Date.now() + mins * 60000).toISOString();
    await pool.query(
      `INSERT INTO hub_settings (key, value, updated_by) VALUES ($1, $2::jsonb, $3)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = CURRENT_TIMESTAMP`,
      [key, JSON.stringify({ until }), admin.id]);
    return respondSuccess(res, 200, { data: { open: true, until } });
  }

  if (req.method === 'POST') {
    const user = requireAuth(req, res);
    if (!user) return;

    const { sessionId } = req.body || {};
    if (!sessionId) return respondError(res, 400, 'sessionId is required');

    const sessionResult = await pool.query(
      'SELECT id, starts_at, ends_at, title, scope FROM sessions WHERE id = $1',
      [sessionId]
    );
    const session = sessionResult.rows[0];
    if (!session) return respondError(res, 404, 'Session not found');

    // An in-person (cohort-only) session needs the live code from the admin's QR. Open webinars are joined online from the
    // hub, so joining the link still counts for those. Admins are not asked for a code.
    const isAdmin = ['chapter_admin', 'super_admin'].includes(user.role);
    if (session.scope !== 'network' && !isAdmin && !codeValid(sessionId, (req.body || {}).code)) {
      return respondError(res, 403, 'Scan the check-in QR code shown at the session to check in. If you cannot scan it, ask an admin to mark you present.');
    }

    // A generous window around the session's scheduled time: open an hour early (people arrive before the start), closed
    // an hour after the end (or 4 hours after the start when no end time is set). Keeps someone from checking in days later
    // off an old QR without needing a rotating code. An admin can also open it by hand (the "Open check-in" button).
    const now = Date.now();
    const startsAt = new Date(session.starts_at).getTime();
    const windowEnd = session.ends_at
      ? new Date(session.ends_at).getTime() + 60 * 60 * 1000
      : startsAt + 4 * 60 * 60 * 1000;
    let openByAdmin = false;
    try {
      const o = (await pool.query('SELECT value FROM hub_settings WHERE key = $1', ['checkin_open_' + sessionId])).rows[0];
      openByAdmin = !!(o && o.value && o.value.until && new Date(o.value.until).getTime() > now);
    } catch (e) { /* settings table not there: only the normal window applies */ }
    if (!openByAdmin && (now < startsAt - 60 * 60 * 1000 || now > windowEnd)) {
      const when = new Date(startsAt).toLocaleString('en-NG', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Lagos' });
      return respondError(res, 403, now < startsAt ? `Check-in opens an hour before the session (${when}, Lagos time).` : 'Check-in for this session has closed. Ask an admin to mark you present.');
    }

    await pool.query(
      `INSERT INTO attendance (session_id, user_id) VALUES ($1, $2)
       ON CONFLICT (session_id, user_id) DO NOTHING`,
      [sessionId, user.id]
    );
    return respondSuccess(res, 201, { sessionId, title: session.title });
  }

  // My own attendance: live sessions joined and lessons completed. For the Club, finishing a lesson (video, questions and
  // summary) and joining a webinar or virtual meeting are how attendance is tracked, so there is no register to sign.
  if (req.method === 'GET' && req.query.mine) {
    const user = requireAuth(req, res);
    if (!user) return;
    const co = (await pool.query(
      `SELECT c.id, c.name, c.kind FROM memberships m JOIN cohorts c ON c.id = m.cohort_id
        WHERE m.user_id = $1 AND m.status IN ('admitted', 'graduated') AND c.kind IN ('program', 'club_track')
        ORDER BY (c.kind = 'program') DESC, m.created_at DESC LIMIT 1`, [user.id])).rows[0];
    if (!co) return respondSuccess(res, 200, { data: null });
    const sessions = (await pool.query(
      `SELECT s.id, s.title, s.starts_at, s.format,
              EXISTS (SELECT 1 FROM attendance a WHERE a.session_id = s.id AND a.user_id = $2) AS attended
         FROM sessions s WHERE (s.cohort_id = $1 OR s.week_id IN (SELECT id FROM weeks WHERE cohort_id = $1)) AND s.starts_at <= NOW()
        ORDER BY s.starts_at DESC LIMIT 100`, [co.id, user.id])).rows;
    let lessons = { opened: 0, done: 0 };
    try {
      if (await require('./lessons').ready(pool)) {
        const r = (await pool.query(
          `SELECT COUNT(*)::int AS opened,
                  COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM submissions s WHERE s.assignment_id = a.id AND s.submitted_by = $2 AND s.status = 'approved'))::int AS done
             FROM assignments a JOIN weeks w ON w.id = a.week_id
            WHERE w.cohort_id = $1 AND a.kind = 'lesson' AND (a.opens_at IS NULL OR a.opens_at <= NOW())`, [co.id, user.id])).rows[0];
        lessons = { opened: r.opened, done: r.done };
      }
    } catch (e) { /* lessons not switched on */ }
    // Videos and readings from the library that they marked as watched or read.
    const mats = await require('./clubPath').materialsByStage(pool, user.id);
    const materials = Object.values(mats).reduce((n, x) => ({ total: n.total + x.total, done: n.done + x.done }), { total: 0, done: 0 });
    const joined = sessions.filter(x => x.attended).length, total = lessons.opened + sessions.length;
    return respondSuccess(res, 200, { data: { cohort: co.name, kind: co.kind, lessons, materials, sessions: { held: sessions.length, joined, list: sessions.slice(0, 20) },
      rate: total ? Math.round((lessons.done + joined) / total * 100) : null } });
  }

  if (req.method === 'GET') {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;

    // ?sessionId=...&code=1: the live check-in code for the QR (changes every 90 seconds).
    if (req.query.code && req.query.sessionId) {
      if (!/^[0-9a-f-]{36}$/i.test(String(req.query.sessionId))) return respondError(res, 400, 'Which session?');
      const s = (await pool.query('SELECT chapter_id, cohort_id, week_id FROM sessions WHERE id = $1', [req.query.sessionId])).rows[0];
      if (!s) return respondError(res, 404, 'Session not found');
      const cid = s.cohort_id || (s.week_id ? (await pool.query('SELECT cohort_id FROM weeks WHERE id = $1', [s.week_id])).rows[0]?.cohort_id : null);
      const co = cid ? (await pool.query('SELECT chapter_id FROM cohorts WHERE id = $1', [cid])).rows[0] : null;
      const ch = (co && co.chapter_id) || s.chapter_id;
      if (ch && !canActOnChapter(admin, ch)) return respondError(res, 403, 'You can only open check-in in your own chapter');
      const now = Date.now();
      return respondSuccess(res, 200, { data: { code: codeFor(req.query.sessionId), refreshInMs: CODE_WINDOW_MS - (now % CODE_WINDOW_MS) } });
    }

    // ?cohortId=...&summary=1: the Attendance page. Every session of the cohort with how many were there,
    // and every member with how many sessions they attended out of those already held.
    if (req.query.cohortId) {
      const co = (await pool.query('SELECT id, chapter_id, name FROM cohorts WHERE id = $1', [req.query.cohortId])).rows[0];
      if (!co) return respondError(res, 404, 'Cohort not found');
      if (!canActOnChapter(admin, co.chapter_id)) return respondError(res, 403, 'You can only view attendance in your own chapter');
      const members = (await pool.query(
        `SELECT u.id, u.first_name, u.last_name, u.email FROM memberships m JOIN users u ON u.id = m.user_id
         WHERE m.cohort_id = $1 AND m.status IN ('admitted', 'graduated') ORDER BY u.first_name, u.last_name`, [co.id])).rows;
      const sessions = (await pool.query(
        `SELECT s.id, s.title, s.starts_at, s.format, w.week_number,
                (SELECT COUNT(*)::int FROM attendance a WHERE a.session_id = s.id AND a.user_id IN
                   (SELECT user_id FROM memberships WHERE cohort_id = $1 AND status IN ('admitted', 'graduated'))) AS present
         FROM sessions s LEFT JOIN weeks w ON w.id = s.week_id
         WHERE s.cohort_id = $1 OR s.week_id IN (SELECT id FROM weeks WHERE cohort_id = $1)
         ORDER BY s.starts_at DESC LIMIT 200`, [co.id])).rows;
      const att = (await pool.query(
        `SELECT a.session_id, a.user_id FROM attendance a WHERE a.session_id = ANY($1::uuid[])`, [sessions.map(x => x.id)])).rows;
      let openUntil = new Map();
      try {
        (await pool.query(`SELECT key, value FROM hub_settings WHERE key LIKE 'checkin_open_%'`)).rows.forEach(r => { if (r.value && r.value.until && new Date(r.value.until).getTime() > Date.now()) openUntil.set(r.key.slice('checkin_open_'.length), r.value.until); });
      } catch (e) { /* settings table not there */ }
      const held = sessions.filter(x => new Date(x.starts_at).getTime() <= Date.now()).map(x => x.id);
      const heldSet = new Set(held);
      const perMember = new Map();
      att.forEach(a => { if (heldSet.has(a.session_id)) perMember.set(a.user_id, (perMember.get(a.user_id) || 0) + 1); });
      return respondSuccess(res, 200, { data: {
        cohort: co.name, members: members.length, held: held.length,
        sessions: sessions.map(x => ({ ...x, held: heldSet.has(x.id), open_until: openUntil.get(x.id) || null })),
        people: members.map(m => ({ id: m.id, name: `${m.first_name} ${m.last_name}`.trim(), email: m.email, attended: perMember.get(m.id) || 0, held: held.length,
          present: att.filter(a => a.user_id === m.id).map(a => a.session_id) })),   // the sessions they were at, for the CSV
      } });
    }

    const { sessionId } = req.query;
    if (!sessionId) return respondError(res, 400, 'sessionId is required');

    const sessionResult = await pool.query('SELECT chapter_id, cohort_id, week_id FROM sessions WHERE id = $1', [sessionId]);
    const session = sessionResult.rows[0];
    if (!session) return respondError(res, 404, 'Session not found');
    if (session.chapter_id && !canActOnChapter(admin, session.chapter_id)) {
      return respondError(res, 403, 'You can only view attendance in your own chapter');
    }

    const result = await pool.query(
      `SELECT u.id, u.first_name, u.last_name, a.checked_in_at
       FROM attendance a JOIN users u ON u.id = a.user_id
       WHERE a.session_id = $1 ORDER BY a.checked_in_at ASC`,
      [sessionId]
    );
    // ?roster=1: also who in the cohort was NOT there, so the admin can mark someone present.
    if (req.query.roster) {
      const cohortId = session.cohort_id || (session.week_id ? (await pool.query('SELECT cohort_id FROM weeks WHERE id = $1', [session.week_id])).rows[0]?.cohort_id : null);
      const absent = cohortId ? (await pool.query(
        `SELECT u.id, u.first_name, u.last_name FROM memberships m JOIN users u ON u.id = m.user_id
         WHERE m.cohort_id = $1 AND m.status IN ('admitted', 'graduated')
           AND u.id NOT IN (SELECT user_id FROM attendance WHERE session_id = $2)
         ORDER BY u.first_name, u.last_name`, [cohortId, sessionId])).rows : [];
      return respondSuccess(res, 200, { data: result.rows, absent });
    }
    return respondSuccess(res, 200, { data: result.rows });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
