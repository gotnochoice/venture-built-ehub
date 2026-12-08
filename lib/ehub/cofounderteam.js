const crypto = require('crypto');
const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { sendEmail, emailConfigured, catchyLayout, esc, SITE_URL } = require('../email');

// Invite your co-founder (needs database/migrations/cofounder_team_v1.sql).
// GET  /api/v1/cofounder-team?token=..             - public: who invited you, to which project (for the sign-up page)
// GET  /api/v1/cofounder-team                      - member: invites I have sent
// GET  /api/v1/cofounder-team?all=1&chapterId=..   - admin: every invite and who has finished onboarding
// POST {action:'invite', projectId, email, firstName}   - a project member (Cohort / Club) invites a co-founder
// POST {action:'resend'|'revoke', id}                   - the person who invited, or an admin
// GET  /api/v1/cofounder-team?ob=1                 - co-founder: my onboarding answers and projects
// POST {action:'ob', roleTitle, bring, hoursPerWeek, equityTalked: 'agreed'|'discussed'|'not_yet', rulesAgreed}   - co-founder: save onboarding

const EMAIL_RE = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/;
const MAX_TEAM = 12;
const INVITES_PER_DAY = 5;
const INVITER_ROLES = ['cohort_member', 'club_member', 'chapter_admin', 'super_admin'];
const isMissingTable = (e) => e && e.code === '42P01';
const EQUITY_ANSWERS = ['agreed', 'discussed', 'not_yet'];
const hasTalked = async (pool) => (await require('./schemaCheck').hasColumns(pool, 'cofounder_onboarding', ['equity_talked']));

function inviteMail(inv, project, inviterName) {
  const url = `${SITE_URL()}/?cofounder=${inv.token}`;
  const hey = inv.first_name ? `Hey ${esc(inv.first_name)} 👋` : 'Hey 👋';
  const html = catchyLayout({
    preheader: `${inviterName} invited you to build ${project.name} together on Venture Built.`, tag: 'CO-FOUNDER INVITE', tagEmoji: '🤝', greeting: hey,
    headline: `${inviterName} wants you on the team`,
    bodyHtml: `<p style="margin:0;">${esc(inviterName)} is building <b>${esc(project.name)}</b> with Venture Built and added you as a co-founder. Join the hub to see the project, message your co-founder, and use the tools and opportunities the programme shares.</p>`,
    extraHtml: '', buttonText: 'Join your team', buttonUrl: url, moreUrl: SITE_URL(),
    footer: 'You got this because someone invited you by email. If you do not know them, you can ignore this message.',
  });
  const text = `${hey.replace(/&[^;]+;/g, '')}\n\n${inviterName} is building ${project.name} with Venture Built and added you as a co-founder.\nJoin your team: ${url}\n\nIf you do not know them, ignore this email.`;
  return { subject: `🤝 ${inviterName} invited you to build ${project.name}`.slice(0, 150), html, text };
}

async function sendInvite(inv, project, inviterName) {
  if (!emailConfigured()) return { ok: false, reason: 'Email is not set up, so share the link yourself.' };
  const m = inviteMail(inv, project, inviterName);
  const r = await sendEmail({ to: inv.email, subject: m.subject, html: m.html, text: m.text });
  return r && r.ok === false ? { ok: false, reason: 'The email could not be sent. Share the link yourself.' } : { ok: true };
}

const linkFor = (token) => `${SITE_URL()}/?cofounder=${token}`;

async function handle(req, res) {
  const pool = getPool();
  try {
    // ---- Public: the invite behind a sign-up link ----
    if (req.method === 'GET' && req.query.token) {
      const r = await pool.query(
        `SELECT i.status, i.email, i.first_name, p.name AS project, u.first_name AS inviter
           FROM cofounder_invites i JOIN projects p ON p.id = i.project_id JOIN users u ON u.id = i.invited_by WHERE i.token = $1`, [String(req.query.token).slice(0, 64)]);
      const row = r.rows[0];
      if (!row || row.status !== 'pending') return respondError(res, 404, 'This invite link is no longer valid. Ask your co-founder to send a new one.');
      return respondSuccess(res, 200, { data: { email: row.email, firstName: row.first_name, project: row.project, inviter: row.inviter } });
    }

    // ---- Admin: every invite ----
    if (req.method === 'GET' && req.query.all) {
      const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
      if (!admin) return;
      if (!canActOnChapter(admin, req.query.chapterId)) return respondError(res, 403, 'You can only view your own chapter');
      const r = await pool.query(
        `SELECT i.id, i.email, i.first_name, i.status, i.created_at, i.accepted_at, p.name AS project, inv.first_name AS inviter_first, inv.last_name AS inviter_last,
                a.first_name AS joined_first, a.last_name AS joined_last, o.completed_at AS onboarded_at
           FROM cofounder_invites i
           JOIN projects p ON p.id = i.project_id JOIN users inv ON inv.id = i.invited_by
           LEFT JOIN users a ON a.id = i.accepted_user_id LEFT JOIN cofounder_onboarding o ON o.user_id = i.accepted_user_id
          WHERE inv.chapter_id = $1 ORDER BY i.created_at DESC LIMIT 500`, [req.query.chapterId]);
      return respondSuccess(res, 200, { data: r.rows, setup: true });
    }

    const user = requireAuth(req, res);
    if (!user) return;
    const me = (await pool.query('SELECT id, role, chapter_id, first_name, last_name FROM users WHERE id = $1', [user.id])).rows[0];
    if (!me) return respondError(res, 401, 'Unauthorized');

    // ---- Co-founder: my onboarding ----
    if (req.method === 'GET' && req.query.ob) {
      if (me.role !== 'cofounder') return respondSuccess(res, 200, { data: null });
      const ob = (await pool.query(`SELECT role_title, bring, hours_per_week, equity_agreed, ${(await hasTalked(pool)) ? 'equity_talked,' : ''} rules_agreed_at, completed_at FROM cofounder_onboarding WHERE user_id = $1`, [me.id])).rows[0] || null;
      const projects = (await pool.query(
        `SELECT p.id, p.name, p.summary, p.owner_id, (SELECT json_agg(json_build_object('id', u.id, 'first_name', u.first_name, 'last_name', u.last_name, 'role', m2.role) ORDER BY m2.added_at)
                    FROM project_members m2 JOIN users u ON u.id = m2.user_id WHERE m2.project_id = p.id) AS team
           FROM project_members pm JOIN projects p ON p.id = pm.project_id WHERE pm.user_id = $1 ORDER BY pm.added_at`, [me.id])).rows;
      return respondSuccess(res, 200, { data: { ob, projects } });
    }
    if (req.method === 'POST' && (req.body || {}).action === 'ob') {
      if (me.role !== 'cofounder') return respondError(res, 403, 'This is for invited co-founders.');
      const b = req.body;
      const roleTitle = String(b.roleTitle || '').trim().slice(0, 80), bring = String(b.bring || '').trim().slice(0, 300);
      const hours = Math.max(0, Math.min(100, parseInt(b.hoursPerWeek, 10) || 0)) || null;
      // An honest answer to a question, not a tick: any of the three answers counts, "not yet" included.
      const talked = EQUITY_ANSWERS.includes(b.equityTalked) ? b.equityTalked : (b.equityAgreed === true ? 'agreed' : null);
      const equity = talked === 'agreed', rules = b.rulesAgreed === true;
      const done = !!(roleTitle && bring.length >= 8 && hours && talked && rules);
      const canTalk = await hasTalked(pool);
      await pool.query(
        `INSERT INTO cofounder_onboarding (user_id, role_title, bring, hours_per_week, equity_agreed, rules_agreed_at, completed_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,CASE WHEN $6::boolean THEN NOW() END, CASE WHEN $7::boolean THEN NOW() END, NOW())
         ON CONFLICT (user_id) DO UPDATE SET role_title = EXCLUDED.role_title, bring = EXCLUDED.bring, hours_per_week = EXCLUDED.hours_per_week,
           equity_agreed = EXCLUDED.equity_agreed,
           rules_agreed_at = CASE WHEN $6::boolean THEN COALESCE(cofounder_onboarding.rules_agreed_at, NOW()) END,
           completed_at = CASE WHEN $7::boolean THEN COALESCE(cofounder_onboarding.completed_at, NOW()) END, updated_at = NOW()`,
        [me.id, roleTitle || null, bring || null, hours, equity, rules, done]);
      if (canTalk) await pool.query('UPDATE cofounder_onboarding SET equity_talked = $2 WHERE user_id = $1', [me.id, talked]);
      // Their role on the team is what they said it is.
      if (roleTitle) await pool.query('UPDATE project_members SET role = $2 WHERE user_id = $1', [me.id, roleTitle]);
      return respondSuccess(res, 200, { ok: true, completed: done });
    }

    // ---- Member: invite, resend, revoke, list ----
    if (req.method === 'GET') {
      const r = await pool.query(
        `SELECT i.id, i.project_id, i.email, i.first_name, i.status, i.token, i.created_at, p.name AS project
           FROM cofounder_invites i JOIN projects p ON p.id = i.project_id
          WHERE i.invited_by = $1 OR i.project_id IN (SELECT project_id FROM project_members WHERE user_id = $1) ORDER BY i.created_at DESC LIMIT 100`, [me.id]);
      return respondSuccess(res, 200, { data: r.rows.map(x => ({ ...x, link: x.status === 'pending' ? linkFor(x.token) : undefined, token: undefined })) });
    }

    if (req.method === 'POST') {
      const b = req.body || {};
      if (!INVITER_ROLES.includes(me.role)) return respondError(res, 403, 'Only Cohort and Club members can invite a co-founder.');

      if (b.action === 'resend' || b.action === 'revoke') {
        const inv = (await pool.query('SELECT i.*, p.name AS project_name FROM cofounder_invites i JOIN projects p ON p.id = i.project_id WHERE i.id = $1', [b.id])).rows[0];
        if (!inv) return respondError(res, 404, 'Invite not found');
        const isAdmin = ['super_admin', 'chapter_admin'].includes(me.role);
        if (inv.invited_by !== me.id && !isAdmin) return respondError(res, 403, 'Only the person who invited can change this.');
        if (inv.status !== 'pending') return respondError(res, 400, 'This invite was already used or cancelled.');
        if (b.action === 'revoke') { await pool.query(`UPDATE cofounder_invites SET status = 'revoked' WHERE id = $1`, [inv.id]); return respondSuccess(res, 200, { ok: true }); }
        const sent = await sendInvite(inv, { name: inv.project_name }, me.first_name || 'Your co-founder');
        return respondSuccess(res, 200, { ok: true, email: sent, link: linkFor(inv.token) });
      }

      if (b.action !== 'invite') return respondError(res, 400, 'Unknown action');
      const email = String(b.email || '').trim().toLowerCase(), firstName = String(b.firstName || '').trim().slice(0, 100);
      if (!EMAIL_RE.test(email) || email.length > 254) return respondError(res, 400, 'Please enter a valid email address.');
      const project = (await pool.query(
        `SELECT p.id, p.name FROM projects p JOIN project_members pm ON pm.project_id = p.id AND pm.user_id = $2 WHERE p.id = $1`, [b.projectId, me.id])).rows[0];
      if (!project) return respondError(res, 403, 'Pick one of your own projects.');
      if ((await pool.query('SELECT 1 FROM users WHERE lower(email) = $1', [email])).rows[0]) {
        return respondError(res, 400, 'That email already has an account. Connect with them in the Member Directory, then add them to your project from there.');
      }
      const team = Number((await pool.query('SELECT COUNT(*)::int AS n FROM project_members WHERE project_id = $1', [project.id])).rows[0].n);
      if (team >= MAX_TEAM) return respondError(res, 400, `A project can have up to ${MAX_TEAM} people.`);
      const recent = Number((await pool.query(`SELECT COUNT(*)::int AS n FROM cofounder_invites WHERE invited_by = $1 AND created_at > NOW() - INTERVAL '1 day'`, [me.id])).rows[0].n);
      if (recent >= INVITES_PER_DAY) return respondError(res, 429, `You can send up to ${INVITES_PER_DAY} invites a day. Please try again tomorrow.`);
      // A newer invite to the same person replaces the old one.
      await pool.query(`UPDATE cofounder_invites SET status = 'revoked' WHERE project_id = $1 AND lower(email) = $2 AND status = 'pending'`, [project.id, email]);
      const token = crypto.randomBytes(24).toString('hex');
      const inv = (await pool.query(
        `INSERT INTO cofounder_invites (project_id, invited_by, email, first_name, token) VALUES ($1,$2,$3,$4,$5) RETURNING id, email, first_name, token`,
        [project.id, me.id, email, firstName || null, token])).rows[0];
      const sent = await sendInvite(inv, project, me.first_name || 'Your co-founder');
      return respondSuccess(res, 201, { id: inv.id, email: sent, link: linkFor(token) });
    }

    return respondError(res, 404, 'Not found');
  } catch (e) {
    if (isMissingTable(e)) {
      if (req.method === 'GET' && req.query.all) return respondSuccess(res, 200, { data: [], setup: false });
      return respondError(res, 503, 'Co-founder invites are not switched on yet. Please check back soon.');
    }
    throw e;
  }
}

module.exports = { handle, MAX_TEAM };
