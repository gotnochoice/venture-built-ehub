const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');

// Feedback from members. Needs database/migrations/feedback_v1.sql.
//   POST /api/v1/feedback {kind, body, page?, anonymous?}    a member sends feedback (a few a day)
//   GET  /api/v1/feedback?chapterId=...&status=new|seen|done|all     admin: read them
//   POST /api/v1/feedback {action:'set-status', id, status, note?}   admin: mark seen or done, with a note
// "Anonymous" means we do not save who sent it at all.

const NOT_READY = 'Feedback is not switched on yet.';
const KINDS = ['broken', 'idea', 'complaint', 'other'];
const STATUSES = ['new', 'seen', 'done'];
const PER_DAY = 5;
const ANON_PER_HOUR = 30;      // anonymous feedback cannot be tied to a person, so the limit is per chapter
const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

async function handle(req, res) {
  const pool = getPool();
  const body = req.body || {};
  try {
    if (req.method === 'GET') {
      const admin = requireRole(req, res, ['super_admin', 'chapter_admin']); if (!admin) return;
      const q = req.query || {};
      if (!q.chapterId) return respondError(res, 400, 'chapterId is required');
      if (!canActOnChapter(admin, q.chapterId)) return respondError(res, 403, 'You can only read your own chapter');
      const status = STATUSES.includes(q.status) ? q.status : null;
      const r = await pool.query(
        `SELECT f.id, f.kind, f.body, f.page, f.status, f.admin_note, f.created_at, f.user_id,
                u.first_name, u.last_name, u.email, u.role
         FROM hub_feedback f LEFT JOIN users u ON u.id = f.user_id
         WHERE f.chapter_id = $1 ${status ? 'AND f.status = $2' : ''}
         ORDER BY (f.status = 'new') DESC, f.created_at DESC LIMIT 200`, status ? [q.chapterId, status] : [q.chapterId]);
      const counts = (await pool.query(`SELECT status, COUNT(*)::int AS n FROM hub_feedback WHERE chapter_id = $1 GROUP BY status`, [q.chapterId])).rows;
      return respondSuccess(res, 200, { data: r.rows.map(x => ({ ...x, email: undefined, anonymous: !x.user_id, who: x.user_id ? `${x.first_name} ${x.last_name}`.trim() : null, whoEmail: x.user_id ? x.email : null })), counts });
    }
    if (req.method !== 'POST') return respondError(res, 404, 'Not found');

    if (body.action === 'set-status') {
      const admin = requireRole(req, res, ['super_admin', 'chapter_admin']); if (!admin) return;
      if (!STATUSES.includes(body.status)) return respondError(res, 400, 'Choose new, seen or done.');
      const f = (await pool.query('SELECT id, chapter_id FROM hub_feedback WHERE id = $1', [body.id])).rows[0];
      if (!f) return respondError(res, 404, 'Not found');
      if (!canActOnChapter(admin, f.chapter_id)) return respondError(res, 403, 'You can only use your own chapter');
      await pool.query('UPDATE hub_feedback SET status = $2, admin_note = COALESCE($3, admin_note), updated_at = NOW() WHERE id = $1', [f.id, body.status, clean(body.note, 500) || null]);
      return respondSuccess(res, 200, { data: { ok: true } });
    }

    const user = requireAuth(req, res); if (!user) return;
    const kind = KINDS.includes(body.kind) ? body.kind : null;
    const text = clean(body.body, 1500);
    if (!kind) return respondError(res, 400, 'Choose what this is about.');
    if (text.length < 10) return respondError(res, 400, 'Tell us a little more (at least 10 characters).');
    const anonymous = body.anonymous === true;
    if (!anonymous) {
      const n = (await pool.query(`SELECT COUNT(*)::int AS n FROM hub_feedback WHERE user_id = $1 AND created_at > NOW() - INTERVAL '1 day'`, [user.id])).rows[0].n;
      if (n >= PER_DAY) return respondError(res, 429, `That is plenty for today (${PER_DAY} a day). Thank you, we read every one.`);
    } else {
      const n = (await pool.query(`SELECT COUNT(*)::int AS n FROM hub_feedback WHERE user_id IS NULL AND chapter_id IS NOT DISTINCT FROM $1 AND created_at > NOW() - INTERVAL '1 hour'`, [user.chapterId || null])).rows[0].n;
      if (n >= ANON_PER_HOUR) return respondError(res, 429, 'A lot of anonymous feedback just came in. Please try again in a little while.');
    }
    await pool.query(
      `INSERT INTO hub_feedback (chapter_id, user_id, kind, body, page) VALUES ($1, $2, $3, $4, $5)`,
      [user.chapterId || null, anonymous ? null : user.id, kind, text, clean(body.page, 60).replace(/[^a-z0-9 _-]/gi, '') || null]);
    return respondSuccess(res, 201, { data: { ok: true } });
  } catch (e) {
    if (e && e.code === '42P01') return respondError(res, 503, NOT_READY);
    throw e;
  }
}

module.exports = { handle };
