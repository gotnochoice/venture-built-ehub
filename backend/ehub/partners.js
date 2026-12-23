const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { hasColumns } = require('./schemaCheck');
const { PARTNER_ROLES, currentRole, forgetRole } = require('./partnerGuard');

// Investor and mentor access (needs database/migrations/partners_v1.sql).
//
// MEMBER   GET  ?listing=1                       my listing + the checklist (what is still missing)
//          POST {action:'request-listing', seeking:['funding'|'mentorship'], pitch, isAdult:true}
//          POST {action:'withdraw-listing'}
//          GET  ?application=1                   my latest investor/mentor application
//          POST {action:'apply-partner', kind, organisation, title, website, focus, why}
// PARTNER  GET  ?founders=1                      approved, adult, listed members (never emails)
//          GET  ?requests=1                      my intro requests and their status
//          POST {action:'request-intro', memberId, note}      (5 a week)
// ADMIN    GET  ?admin=listings|applications|intros&status=pending|approved|declined|...
//          POST {action:'decide-listing', userId, status:'approved'|'declined', note}
//          POST {action:'decide-partner', id, status:'approved'|'declined', note}      (approval sets the role)
//          POST {action:'decide-intro', id, status:'introduced'|'declined', note}

const NOT_READY = 'Investor and mentor access is not switched on yet.';
const SEEKING = ['funding', 'mentorship'];
const EVIDENCE_MILESTONES = ['talked_to_users', 'validated_problem', 'first_prototype', 'first_user', 'shipped'];
const GOOD_STAGES = ['testing', 'prototype', 'product', 'launched'];
const NEED = { bio: 40, problem: 40, evidence: 3, modules: 3, approvedWork: 2, activeDays: 30 };
const WEEKLY_INTROS = 5;
const MEMBER_ROLES = ['member', 'community_member', 'club_member', 'cohort_member'];

async function ready(pool) {
  return (await hasColumns(pool, 'investor_listings', ['status', 'seeking', 'is_adult']))
    && (await hasColumns(pool, 'partner_applications', ['kind', 'status']))
    && (await hasColumns(pool, 'partner_intro_requests', ['partner_id', 'member_id', 'status']));
}

// A mentor account exists from sign-up, but sees nothing until the team approves the application.
async function approvedPartner(pool, userId) {
  const r = await pool.query(`SELECT 1 FROM partner_applications WHERE user_id = $1 AND status = 'approved' LIMIT 1`, [userId]);
  return !!r.rows[0];
}

async function one(pool, sql, params, fallback) {
  try { const r = await pool.query(sql, params); return r.rows[0] || fallback; } catch (e) { return fallback; }
}

// "Serious" is measured, not guessed: real work shown on the hub. The admin still approves every listing.
async function computeChecklist(pool, userId) {
  const prof = await one(pool, 'SELECT bio, department FROM profiles WHERE user_id = $1', [userId], {});
  const proj = await one(pool,
    `SELECT COUNT(*)::int AS n FROM projects WHERE owner_id = $1 AND hidden_at IS NULL
       AND length(coalesce(problem, '')) >= $2 AND stage = ANY($3::text[])`, [userId, NEED.problem, GOOD_STAGES], { n: 0 });
  const evid = await one(pool,
    `SELECT COUNT(*)::int AS n FROM builder_log_entries WHERE user_id = $1 AND milestone_type = ANY($2::text[])`,
    [userId, EVIDENCE_MILESTONES], { n: 0 });
  const mods = await one(pool, 'SELECT COUNT(*)::int AS n FROM learn_completions WHERE user_id = $1', [userId], { n: 0 });
  const appr = await one(pool, `SELECT COUNT(*)::int AS n FROM submissions WHERE submitted_by = $1 AND status = 'approved'`, [userId], { n: 0 });
  const seen = await one(pool, 'SELECT last_seen_at FROM users WHERE id = $1', [userId], {});
  const bioLen = (prof.bio || '').trim().length;
  const activeAgo = seen.last_seen_at ? (Date.now() - new Date(seen.last_seen_at).getTime()) / 86400000 : Infinity;
  const items = [
    { key: 'profile', label: 'A full profile: a short bio (40+ characters) and your department', met: bioLen >= NEED.bio && !!(prof.department || '').trim(), have: bioLen >= NEED.bio ? 'bio done' : `bio ${bioLen}/${NEED.bio}`, need: 'bio + department' },
    { key: 'project', label: 'A project with the problem written down (40+ characters), at the Testing stage or beyond', met: proj.n >= 1, have: proj.n, need: 1 },
    { key: 'evidence', label: 'Proof you worked with real users: 3 My Journey entries tagged talked to users, validated problem, prototype, first user or shipped', met: evid.n >= NEED.evidence, have: evid.n, need: NEED.evidence },
    { key: 'learning', label: 'Learning: 3 Learn modules finished, or 2 approved assignments', met: mods.n >= NEED.modules || appr.n >= NEED.approvedWork, have: Math.max(mods.n, appr.n), need: 3 },
    { key: 'active', label: 'Active on the hub in the last 30 days', met: activeAgo <= NEED.activeDays, have: activeAgo === Infinity ? 'not yet' : `${Math.floor(activeAgo)} days ago`, need: '30 days' },
  ];
  return { items, allMet: items.every(i => i.met) };
}

const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
function cleanLink(v) {
  const s = clean(v, 300); if (!s) return { ok: true, value: null };
  try { const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); if (u.protocol === 'http:' || u.protocol === 'https:') return { ok: true, value: u.toString() }; } catch (e) { /* fall through */ }
  return { ok: false };
}

async function handle(req, res) {
  const user = requireAuth(req, res);
  if (!user) return;
  const pool = getPool();
  if (!(await ready(pool))) return respondError(res, 503, NOT_READY);
  const q = req.query || {};
  const body = req.body || {};
  const dbRole = (await currentRole(pool, user.id)) || user.role;
  const isAdmin = ['super_admin', 'chapter_admin'].includes(dbRole);
  const isPartner = PARTNER_ROLES.includes(dbRole);

  try {
    // ---------------- admin ----------------
    if (req.method === 'GET' && q.admin) {
      const admin = requireRole(req, res, ['super_admin', 'chapter_admin']); if (!admin) return;
      const scope = admin.role === 'super_admin' ? '' : 'AND u.chapter_id = $2';
      const status = clean(q.status, 12) || 'pending';
      const params = [status]; if (admin.role !== 'super_admin') params.push(admin.chapterId);
      if (q.admin === 'listings') {
        const r = await pool.query(
          `SELECT l.user_id, l.status, l.seeking, l.pitch, l.checklist, l.admin_note, l.requested_at, l.decided_at,
                  u.first_name, u.last_name, u.email, p.department, p.year_level, p.bio,
                  (SELECT json_build_object('name', name, 'summary', summary, 'problem', problem, 'stage', stage)
                     FROM projects WHERE owner_id = u.id AND hidden_at IS NULL ORDER BY updated_at DESC LIMIT 1) AS project
           FROM investor_listings l JOIN users u ON u.id = l.user_id LEFT JOIN profiles p ON p.user_id = u.id
           WHERE ($1 = 'all' OR l.status = $1) ${scope} ORDER BY l.requested_at DESC LIMIT 100`, params);
        return respondSuccess(res, 200, { data: r.rows });
      }
      if (q.admin === 'applications') {
        const r = await pool.query(
          `SELECT a.id, a.kind, a.organisation, a.title, a.website, a.focus, a.why, a.status, a.admin_note, a.created_at, a.decided_at,
                  u.first_name, u.last_name, u.email
           FROM partner_applications a JOIN users u ON u.id = a.user_id
           WHERE ($1 = 'all' OR a.status = $1) ${scope} ORDER BY a.created_at DESC LIMIT 100`, params);
        // What they wrote on the website's mentor form, matched by email, so the team can read it after approving too.
        try {
          const emails = [...new Set(r.rows.map(x => String(x.email || '').toLowerCase()).filter(Boolean))];
          if (emails.length) {
            const site = (await pool.query(
              `SELECT DISTINCT ON (LOWER(email)) LOWER(email) AS email, full_name, phone, role_title, linkedin_url, built_or_backed, help_types,
                      help_types_other, availability, something_else, sponsor_interest, mentor_path, created_at
                 FROM mentor_applications WHERE LOWER(email) = ANY($1::text[]) ORDER BY LOWER(email), created_at DESC`, [emails])).rows;
            const byEmail = new Map(site.map(x => [x.email, x]));
            r.rows.forEach(x => { x.site = byEmail.get(String(x.email || '').toLowerCase()) || null; });
          }
        } catch (e) { /* no website form table: show the hub application alone */ }
        return respondSuccess(res, 200, { data: r.rows });
      }
      if (q.admin === 'intros') {
        const scopeM = admin.role === 'super_admin' ? '' : 'AND m.chapter_id = $2';
        const r = await pool.query(
          `SELECT r.id, r.note, r.status, r.admin_note, r.created_at, r.decided_at,
                  pu.first_name AS partner_first, pu.last_name AS partner_last, pu.email AS partner_email, pu.role AS partner_role,
                  (SELECT organisation FROM partner_applications WHERE user_id = pu.id AND status = 'approved' ORDER BY decided_at DESC LIMIT 1) AS partner_org,
                  m.first_name AS member_first, m.last_name AS member_last, m.email AS member_email,
                  (SELECT pitch FROM investor_listings WHERE user_id = m.id) AS member_pitch
           FROM partner_intro_requests r JOIN users pu ON pu.id = r.partner_id JOIN users m ON m.id = r.member_id
           WHERE ($1 = 'all' OR r.status = $1) ${scopeM} ORDER BY r.created_at DESC LIMIT 100`, params);
        return respondSuccess(res, 200, { data: r.rows });
      }
      return respondError(res, 400, 'Unknown list.');
    }
    if (req.method === 'POST' && ['decide-listing', 'decide-partner', 'decide-intro'].includes(body.action)) {
      const admin = requireRole(req, res, ['super_admin', 'chapter_admin']); if (!admin) return;
      const note = clean(body.note, 500) || null;
      const chapterOk = async (userId) => {
        const r = await pool.query('SELECT chapter_id FROM users WHERE id = $1', [userId]);
        return r.rows[0] && canActOnChapter(admin, r.rows[0].chapter_id);
      };
      if (body.action === 'decide-listing') {
        if (!['approved', 'declined'].includes(body.status)) return respondError(res, 400, 'Choose approve or decline.');
        if (!(await chapterOk(body.userId))) return respondError(res, 403, 'You can only decide for your own chapter.');
        const r = await pool.query(
          `UPDATE investor_listings SET status = $2, admin_note = $3, decided_at = NOW(), decided_by = $4
           WHERE user_id = $1 AND status IN ('pending', 'approved', 'declined') RETURNING user_id`, [body.userId, body.status, note, admin.id]);
        if (!r.rows[0]) return respondError(res, 404, 'Listing not found.');
        return respondSuccess(res, 200, { ok: true });
      }
      if (body.action === 'decide-partner') {
        if (!['approved', 'declined'].includes(body.status)) return respondError(res, 400, 'Choose approve or decline.');
        const a = (await pool.query('SELECT id, user_id, kind FROM partner_applications WHERE id = $1', [body.id])).rows[0];
        if (!a) return respondError(res, 404, 'Application not found.');
        if (!(await chapterOk(a.user_id))) return respondError(res, 403, 'You can only decide for your own chapter.');
        await pool.query(`UPDATE partner_applications SET status = $2, admin_note = $3, decided_at = NOW(), decided_by = $4 WHERE id = $1`, [a.id, body.status, note, admin.id]);
        if (body.status === 'approved') {
          // Never touch an admin account; only ordinary members become partners.
          await pool.query(`UPDATE users SET role = $2 WHERE id = $1 AND role = ANY($3::text[])`, [a.user_id, a.kind, MEMBER_ROLES]);
          forgetRole(a.user_id);
        } else {
          // Declined: a mentor sign-up falls back to an ordinary student account.
          await pool.query(`UPDATE users SET role = 'community_member' WHERE id = $1 AND role = ANY($2::text[])`, [a.user_id, ['investor', 'mentor']]);
          forgetRole(a.user_id);
        }
        return respondSuccess(res, 200, { ok: true });
      }
      if (body.action === 'decide-intro') {
        if (!['introduced', 'declined'].includes(body.status)) return respondError(res, 400, 'Choose introduced or declined.');
        const rq = (await pool.query('SELECT id, member_id FROM partner_intro_requests WHERE id = $1', [body.id])).rows[0];
        if (!rq) return respondError(res, 404, 'Request not found.');
        if (!(await chapterOk(rq.member_id))) return respondError(res, 403, 'You can only decide for your own chapter.');
        await pool.query(`UPDATE partner_intro_requests SET status = $2, admin_note = $3, decided_at = NOW(), decided_by = $4 WHERE id = $1`, [rq.id, body.status, note, admin.id]);
        return respondSuccess(res, 200, { ok: true });
      }
    }

    // ---------------- partner (investor / mentor) ----------------
    if (req.method === 'GET' && q.status) {
      if (!isPartner) return respondError(res, 403, 'This page is for mentors.');
      const app = (await pool.query(
        `SELECT kind, organisation, title, status, admin_note, created_at FROM partner_applications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`, [user.id])).rows[0] || null;
      const n = (sql) => pool.query(sql, [user.id]).then(r => r.rows[0].n).catch(() => 0);
      const stats = app && app.status === 'approved' ? {
        requested: await n(`SELECT COUNT(*)::int AS n FROM partner_intro_requests WHERE partner_id = $1`),
        introduced: await n(`SELECT COUNT(*)::int AS n FROM partner_intro_requests WHERE partner_id = $1 AND status = 'introduced'`),
        waiting: await n(`SELECT COUNT(*)::int AS n FROM partner_intro_requests WHERE partner_id = $1 AND status = 'pending'`),
        listed: (await pool.query(`SELECT COUNT(*)::int AS n FROM investor_listings WHERE status = 'approved' AND is_adult = true AND 'mentorship' = ANY(seeking)`)).rows[0].n,
      } : null;
      return respondSuccess(res, 200, { data: { application: app, stats } });
    }
    if (req.method === 'GET' && (q.founders || q.requests)) {
      if (!isPartner || !(await approvedPartner(pool, user.id))) return respondError(res, 403, 'Your mentor application is still being reviewed.');
      if (q.requests) {
        const r = await pool.query(
          `SELECT r.id, r.status, r.note, r.created_at, r.decided_at, u.first_name, u.last_name
           FROM partner_intro_requests r JOIN users u ON u.id = r.member_id
           WHERE r.partner_id = $1 ORDER BY r.created_at DESC LIMIT 50`, [user.id]);
        return respondSuccess(res, 200, { data: r.rows });
      }
      const want = dbRole === 'mentor' ? 'mentorship' : 'funding';
      const canSuspend = await hasColumns(pool, 'users', ['suspended_at']);
      const r = await pool.query(
        `SELECT u.id, u.first_name, u.last_name, p.department, p.year_level, p.profile_image_url,
                l.seeking, l.pitch, l.decided_at,
                (SELECT json_build_object('name', name, 'summary', summary, 'problem', problem, 'building', building, 'stage', stage, 'links', links)
                   FROM projects WHERE owner_id = u.id AND hidden_at IS NULL ORDER BY updated_at DESC LIMIT 1) AS project,
                (SELECT COUNT(*)::int FROM builder_log_entries WHERE user_id = u.id AND milestone_type = ANY($3::text[])) AS evidence_entries,
                (SELECT COUNT(*)::int FROM learn_completions WHERE user_id = u.id) AS modules_done,
                u.last_seen_at,
                ir.status AS intro_status
         FROM investor_listings l
         JOIN users u ON u.id = l.user_id
         LEFT JOIN profiles p ON p.user_id = u.id
         LEFT JOIN partner_intro_requests ir ON ir.partner_id = $1 AND ir.member_id = u.id
         WHERE l.status = 'approved' AND l.is_adult = true AND $2 = ANY(l.seeking)
               ${canSuspend ? 'AND u.suspended_at IS NULL' : ''}
         ORDER BY l.decided_at DESC NULLS LAST LIMIT 60`, [user.id, want, EVIDENCE_MILESTONES]);
      return respondSuccess(res, 200, { data: r.rows });
    }
    if (req.method === 'POST' && body.action === 'request-intro') {
      if (!isPartner || !(await approvedPartner(pool, user.id))) return respondError(res, 403, 'This is for approved mentors.');
      const note = clean(body.note, 600);
      if (note.length < 10) return respondError(res, 400, 'Add a short note on why you would like to meet (at least 10 characters).');
      const target = (await pool.query(
        `SELECT 1 FROM investor_listings WHERE user_id = $1 AND status = 'approved' AND is_adult = true`, [body.memberId])).rows[0];
      if (!target) return respondError(res, 404, 'That founder is not listed.');
      const week = (await pool.query(
        `SELECT COUNT(*)::int AS n FROM partner_intro_requests WHERE partner_id = $1 AND created_at > NOW() - INTERVAL '7 days'`, [user.id])).rows[0].n;
      if (week >= WEEKLY_INTROS) return respondError(res, 429, `You can request up to ${WEEKLY_INTROS} intros a week. Please try again later.`);
      try {
        await pool.query('INSERT INTO partner_intro_requests (partner_id, member_id, note) VALUES ($1, $2, $3)', [user.id, body.memberId, note]);
      } catch (e) {
        if (e.code === '23505') return respondError(res, 409, 'You have already asked to meet this founder.');
        throw e;
      }
      return respondSuccess(res, 201, { ok: true });
    }

    // ---------------- member ----------------
    if (isPartner || isAdmin) {
      if (req.method === 'GET' && (q.listing || q.application)) return respondSuccess(res, 200, { data: null });
      return respondError(res, 403, 'Not available for this account.');
    }
    if (req.method === 'GET' && q.listing) {
      const l = (await pool.query('SELECT status, seeking, pitch, is_adult, admin_note, requested_at, decided_at FROM investor_listings WHERE user_id = $1', [user.id])).rows[0] || null;
      const checklist = await computeChecklist(pool, user.id);
      return respondSuccess(res, 200, { data: { listing: l, checklist } });
    }
    if (req.method === 'POST' && body.action === 'request-listing') {
      if (body.isAdult !== true) return respondError(res, 400, 'Only members aged 18 or over can be shown to investors and mentors. Please confirm you are 18 or over.');
      const seeking = [...new Set((Array.isArray(body.seeking) ? body.seeking : []).filter(s => SEEKING.includes(s)))];
      if (!seeking.length) return respondError(res, 400, 'Say what you are after: funding, mentorship or both.');
      const pitch = clean(body.pitch, 300);
      if (pitch.length < 20) return respondError(res, 400, 'Write one clear line about what you are building (at least 20 characters).');
      const checklist = await computeChecklist(pool, user.id);
      if (!checklist.allMet) return respondError(res, 400, 'Finish the checklist first: ' + checklist.items.filter(i => !i.met).map(i => i.key).join(', ') + '.');
      await pool.query(
        `INSERT INTO investor_listings (user_id, status, seeking, pitch, is_adult, checklist, requested_at, decided_at, decided_by, admin_note)
         VALUES ($1, 'pending', $2, $3, true, $4, NOW(), NULL, NULL, NULL)
         ON CONFLICT (user_id) DO UPDATE SET status = 'pending', seeking = $2, pitch = $3, is_adult = true, checklist = $4,
           requested_at = NOW(), decided_at = NULL, decided_by = NULL, admin_note = NULL`,
        [user.id, seeking, pitch, JSON.stringify(checklist.items)]);
      return respondSuccess(res, 201, { ok: true });
    }
    if (req.method === 'POST' && body.action === 'withdraw-listing') {
      await pool.query(`UPDATE investor_listings SET status = 'withdrawn' WHERE user_id = $1`, [user.id]);
      return respondSuccess(res, 200, { ok: true });
    }
    if (req.method === 'GET' && q.application) {
      const a = (await pool.query(`SELECT id, kind, organisation, status, admin_note, created_at FROM partner_applications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`, [user.id])).rows[0] || null;
      return respondSuccess(res, 200, { data: a });
    }
    if (req.method === 'POST' && body.action === 'apply-partner') {
      const kind = body.kind;
      if (kind === 'investor') return respondError(res, 400, 'Investor access is coming soon.');
      if (kind !== 'mentor') return respondError(res, 400, 'Choose mentor.');
      const organisation = clean(body.organisation, 200);
      if (!organisation) return respondError(res, 400, 'Tell us your fund, company or what you do.');
      const why = clean(body.why, 1500);
      if (why.length < 20) return respondError(res, 400, 'Tell us a little more about why you want to meet founders here (at least 20 characters).');
      const link = cleanLink(body.website); if (!link.ok) return respondError(res, 400, 'That website or LinkedIn link does not look right.');
      const open = (await pool.query(`SELECT 1 FROM partner_applications WHERE user_id = $1 AND status = 'pending'`, [user.id])).rows[0];
      if (open) return respondError(res, 409, 'You already have an application waiting for review.');
      await pool.query(
        `INSERT INTO partner_applications (user_id, kind, organisation, title, website, focus, why) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [user.id, kind, organisation, clean(body.title, 200) || null, link.value, clean(body.focus, 600) || null, why]);
      return respondSuccess(res, 201, { ok: true });
    }
    return respondError(res, 404, 'Not found');
  } catch (error) {
    if (error && error.code === '42P01') return respondError(res, 503, NOT_READY);
    throw error;
  }
}

module.exports = { handle, computeChecklist, clean, cleanLink };
