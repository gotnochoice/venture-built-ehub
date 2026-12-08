const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireRole, canActOnChapter } = require('./access');
const { promoteToChapter, promoteToClub } = require('./memberships');
const { randomUUID: uuidv4 } = require('crypto');

// A cohort's email list (admin only). Needs database/migrations/cohort_roster_v1.sql.
//   GET  /api/v1/roster?cohortId=...                 the list: who is waiting, who has joined
//   POST {action:'add', cohortId, emails}            paste any mix of emails (spaces, commas or lines)
//   POST {action:'remove', id}                       take one off the list (only if they have not joined)
// People who sign up later with a listed email are admitted at sign-up (see admitIfAcceptedOnMarketingSite);
// people already on the hub are admitted right now.

const NOT_READY = 'The cohort email list is not switched on yet. Run database/migrations/cohort_roster_v1.sql in Supabase.';
const EMAIL_RE = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/;
const MAX_EMAILS = 300;
const MOVABLE = ['member', 'community_member'];   // admins and people already in a programme are never changed here

async function handle(req, res) {
  const admin = requireRole(req, res, ['super_admin', 'chapter_admin']); if (!admin) return;
  const pool = getPool();
  const q = req.query || {}, body = req.body || {};
  try {
    if (req.method === 'GET') {
      if (!q.cohortId) return respondError(res, 400, 'cohortId is required');
      const c = (await pool.query('SELECT chapter_id FROM cohorts WHERE id = $1', [q.cohortId])).rows[0];
      if (!c) return respondError(res, 404, 'Cohort not found');
      if (!canActOnChapter(admin, c.chapter_id)) return respondError(res, 403, 'You can only use your own chapter');
      const r = await pool.query(
        `SELECT i.id, i.email, i.created_at, i.claimed_at, u.first_name, u.last_name
         FROM cohort_invites i LEFT JOIN users u ON u.id = i.claimed_user_id
         WHERE i.cohort_id = $1
           AND (i.claimed_at IS NULL OR EXISTS (SELECT 1 FROM memberships m WHERE m.cohort_id = i.cohort_id AND m.user_id = i.claimed_user_id AND m.status IN ('admitted', 'graduated')))
         ORDER BY (i.claimed_at IS NULL) DESC, i.created_at DESC LIMIT 500`, [q.cohortId]);
      return respondSuccess(res, 200, { data: r.rows });
    }
    if (req.method !== 'POST') return respondError(res, 404, 'Not found');

    if (body.action === 'remove') {
      const i = (await pool.query(
        `SELECT i.id, c.chapter_id FROM cohort_invites i JOIN cohorts c ON c.id = i.cohort_id WHERE i.id = $1 AND i.claimed_at IS NULL`, [body.id])).rows[0];
      if (!i) return respondError(res, 404, 'That email is not waiting any more.');
      if (!canActOnChapter(admin, i.chapter_id)) return respondError(res, 403, 'You can only use your own chapter');
      await pool.query('DELETE FROM cohort_invites WHERE id = $1', [i.id]);
      return respondSuccess(res, 200, { data: { ok: true } });
    }

    if (body.action !== 'add') return respondError(res, 404, 'Not found');
    const cohort = (await pool.query('SELECT id, chapter_id, kind FROM cohorts WHERE id = $1', [body.cohortId])).rows[0];
    if (!cohort || !['program', 'club_track'].includes(cohort.kind)) return respondError(res, 404, 'Cohort not found');
    if (!canActOnChapter(admin, cohort.chapter_id)) return respondError(res, 403, 'You can only use your own chapter');
    const raw = String(body.emails || '').toLowerCase().split(/[\s,;]+/).filter(Boolean);
    const invalid = [...new Set(raw.filter(e => !EMAIL_RE.test(e) || e.length > 254))];
    const emails = [...new Set(raw.filter(e => EMAIL_RE.test(e) && e.length <= 254))];
    if (!emails.length) return respondError(res, 400, 'Paste at least one email address.');
    if (emails.length > MAX_EMAILS) return respondError(res, 400, `Add up to ${MAX_EMAILS} emails at a time.`);

    let added = 0, admittedNow = 0, alreadyListed = 0;
    const skipped = [];
    for (const email of emails) {
      const ins = await pool.query(
        `INSERT INTO cohort_invites (cohort_id, email, added_by) VALUES ($1, $2, $3) ON CONFLICT (cohort_id, email) DO NOTHING RETURNING id`, [cohort.id, email, admin.id]);
      // Already on this cohort's list? Usually nothing to do. But if that person is on the hub and was taken off
      // the cohort since (withdrawn), pasting the email again brings them back.
      const inviteId = ins.rows[0] ? ins.rows[0].id : (await pool.query('SELECT id FROM cohort_invites WHERE cohort_id = $1 AND email = $2', [cohort.id, email])).rows[0]?.id;
      const wasListed = !ins.rows[0];
      const u = (await pool.query('SELECT id, role, chapter_id FROM users WHERE lower(email) = $1', [email])).rows[0];
      if (wasListed) {
        const active = u && (await pool.query(`SELECT 1 FROM memberships WHERE cohort_id = $1 AND user_id = $2 AND status IN ('admitted', 'graduated')`, [cohort.id, u.id])).rows[0];
        if (!u || active || !MOVABLE.includes(u.role)) { alreadyListed++; continue; }
      } else { added++; }
      if (!u) continue;                                     // not on the hub yet: they are admitted when they sign up
      if (!MOVABLE.includes(u.role)) { skipped.push({ email, reason: 'already in a programme or an admin' }); continue; }
      if (u.chapter_id && u.chapter_id !== cohort.chapter_id) { skipped.push({ email, reason: 'in a different chapter' }); continue; }
      const existing = (await pool.query(`SELECT 1 FROM memberships WHERE user_id = $1 AND status IN ('admitted', 'graduated') LIMIT 1`, [u.id])).rows[0];
      if (existing) { skipped.push({ email, reason: 'already in a cohort' }); continue; }
      await pool.query(
        `INSERT INTO memberships (id, cohort_id, user_id, status, decided_at) VALUES ($1, $2, $3, 'admitted', CURRENT_TIMESTAMP)
         ON CONFLICT (cohort_id, user_id) DO UPDATE SET status = 'admitted', decided_at = CURRENT_TIMESTAMP`, [uuidv4(), cohort.id, u.id]);
      if (cohort.kind === 'club_track') await promoteToClub(pool, u.id, cohort.chapter_id); else await promoteToChapter(pool, u.id, cohort.chapter_id);
      await pool.query('UPDATE cohort_invites SET claimed_user_id = $1, claimed_at = NOW() WHERE id = $2', [u.id, inviteId]);
      admittedNow++;
    }
    return respondSuccess(res, 200, { data: { added, admittedNow, waiting: Math.max(0, added - admittedNow - skipped.length), alreadyListed, skipped, invalid } });
  } catch (e) {
    if (e && e.code === '42P01') return respondError(res, 503, NOT_READY);
    throw e;
  }
}

module.exports = { handle };
