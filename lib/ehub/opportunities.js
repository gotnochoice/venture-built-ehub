const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { hasColumns } = require('./schemaCheck');
const { postUpdate } = require('./updates');
const { sendEmail, emailConfigured, layout, esc, SITE_URL } = require('../email');
const { randomUUID: uuidv4 } = require('crypto');   // Node's built-in

const KINDS = ['paid_job', 'volunteer', 'freelance', 'internship', 'fellowship', 'competition', 'hackathon', 'grant', 'event', 'workshop', 'mentorship', 'collaboration', 'credits', 'perk', 'other'];
const COLUMNS = 'id, chapter_id, title, kind, organisation, description, link, location, deadline, status, created_at';
const COLUMNS_V2 = COLUMNS + ', posted_by, pay_type, pay_detail, hours, work_mode, adults_only, apply_email, reject_note';
// What an employer can post, and the rules that keep it safe for students.
const JOB_KINDS = ['paid_job', 'internship', 'volunteer', 'freelance'];
const PAY_TYPES = ['paid', 'stipend', 'unpaid'];
const WORK_MODES = ['remote', 'onsite', 'hybrid'];
const DAILY_POST_LIMIT = 5;
const SCAM_WORDS = /(registration|application|processing|training|admin|uniform|starter[- ]?kit)\s+fee|pay\s+(a\s+)?(fee|deposit)|send\s+(us\s+)?money|western\s*union|bitcoin|crypto\s+wallet|gift\s*card|bank\s+(details|account\s+number)/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

async function v2Ready(pool) {
  return (await hasColumns(pool, 'opportunities', ['pay_type', 'pay_detail', 'hours', 'work_mode', 'adults_only', 'apply_email', 'reject_note', 'decided_at']))
    && (await hasColumns(pool, 'employer_profiles', ['user_id', 'company', 'trusted']));
}

// The employer's own post, checked. Returns {fields} or {error}.
function cleanJob(body) {
  const b = body || {};
  const text = (k, max) => (typeof b[k] === 'string' ? b[k].trim().slice(0, max) : '');
  const title = text('title', 200);
  if (title.length < 4) return { error: 'Give the role a clear title.' };
  if (!JOB_KINDS.includes(b.kind)) return { error: 'Pick what kind of role this is.' };
  const description = text('description', 4000);
  if (description.length < 40) return { error: 'Describe the role in a few lines (at least 40 characters): what the student will do and what you need.' };
  if (SCAM_WORDS.test(`${title} ${description}`)) return { error: 'Posts that ask applicants to pay a fee, send money or share bank details are not allowed on Venture Built.' };
  if (b.noFees !== true) return { error: 'Please confirm you will never ask applicants to pay anything.' };
  const payType = PAY_TYPES.includes(b.payType) ? b.payType : '';
  if (!payType) return { error: 'Say whether the role is paid, a stipend or unpaid.' };
  if (b.kind === 'paid_job' && payType !== 'paid') return { error: 'A paid job has to be paid. For a stipend or unpaid work, pick Internship, Volunteer or Freelance.' };
  if (b.kind === 'volunteer' && payType !== 'unpaid') return { error: 'A volunteer role is unpaid. Pick Internship or Freelance if you pay.' };
  const payDetail = text('payDetail', 120);
  if (payType !== 'unpaid' && payDetail.length < 2) return { error: 'Say how much it pays, or the range (for example NGN 50,000 a month).' };
  const workMode = WORK_MODES.includes(b.workMode) ? b.workMode : '';
  if (!workMode) return { error: 'Say whether it is remote, on-site or hybrid.' };
  const location = text('location', 200);
  if (workMode !== 'remote' && !location) return { error: 'Add the location for an on-site or hybrid role.' };
  const link = cleanLink(b.link);
  if (!link.ok) return { error: 'The apply link must start with http:// or https://' };
  const applyEmail = text('applyEmail', 200);
  if (applyEmail && !EMAIL_RE.test(applyEmail)) return { error: 'That apply email does not look right.' };
  if (!link.value && !applyEmail) return { error: 'Tell students how to apply: add a link or an email.' };
  let deadline = null;
  if (b.deadline) {
    if (!(/^\d{4}-\d{2}-\d{2}$/.test(b.deadline) && !isNaN(Date.parse(b.deadline)))) return { error: 'The deadline must be a valid date.' };
    deadline = b.deadline;
  }
  return { fields: { title, kind: b.kind, description, pay_type: payType, pay_detail: payType === 'unpaid' ? null : payDetail, hours: text('hours', 60) || null,
    work_mode: workMode, location: location || null, link: link.value, apply_email: applyEmail || null, deadline, adults_only: b.adultsOnly === true } };
}

async function mailEmployer(pool, userId, subject, heading, bodyHtml) {
  if (!emailConfigured()) return;
  try {
    const u = (await pool.query('SELECT email, first_name FROM users WHERE id = $1', [userId])).rows[0];
    if (!u || !u.email) return;
    await sendEmail({ to: u.email, subject, html: layout({ heading, bodyHtml, buttonText: 'Open your posts', buttonUrl: SITE_URL(), footer: 'You are getting this because you posted a role on Venture Built.' }), text: `${heading}\n\n${bodyHtml.replace(/<[^>]+>/g, ' ')}\n${SITE_URL()}` });
  } catch (e) { /* email is a bonus */ }
}

// Postgres "relation does not exist": the SQL hasn't been run yet.
const isMissingTable = (e) => e && e.code === '42P01';

function cleanLink(value) {
  if (value == null || String(value).trim() === '') return { ok: true, value: null };
  try {
    const u = new URL(String(value).trim());
    if (u.protocol === 'http:' || u.protocol === 'https:') return { ok: true, value: u.toString() };
  } catch (e) { /* fall through */ }
  return { ok: false };
}

function cleanFields(body, partial) {
  const out = {};
  const b = body || {};
  const text = (k, max) => (typeof b[k] === 'string' ? b[k].trim().slice(0, max) || null : null);
  if (!partial || 'title' in b) {
    out.title = text('title', 200);
    if (!out.title) return { error: 'A title is required' };
  }
  if (!partial || 'kind' in b) {
    if (!KINDS.includes(b.kind)) return { error: 'Pick a type for this opportunity' };
    out.kind = b.kind;
  }
  if (!partial || 'organisation' in b) out.organisation = text('organisation', 200);
  if (!partial || 'description' in b) out.description = text('description', 4000);
  if (!partial || 'location' in b) out.location = text('location', 200);
  if (!partial || 'link' in b) {
    const l = cleanLink(b.link);
    if (!l.ok) return { error: 'The link must start with http:// or https://' };
    out.link = l.value;
  }
  if (!partial || 'deadline' in b) {
    if (b.deadline == null || b.deadline === '') out.deadline = null;
    else if (/^\d{4}-\d{2}-\d{2}$/.test(b.deadline) && !isNaN(Date.parse(b.deadline))) out.deadline = b.deadline;
    else return { error: 'The deadline must be a valid date' };
  }
  return { fields: out };
}

// GET    /api/v1/opportunities                      - member: open opportunities in my chapter
// GET    /api/v1/opportunities?all=1&chapterId=...  - admin: everything in a chapter
// POST   /api/v1/opportunities {chapterId, ...}     - admin: post one
// PATCH  /api/v1/opportunities/:id {...}            - admin: edit, or {status:'archived'|'published'}
// DELETE /api/v1/opportunities/:id                  - admin: remove
async function handle(req, res, { id } = {}) {
  const pool = getPool();
  try {
    // ---- Employer side: my company, my posts ----
    if (req.method === 'GET' && req.query.mine) {
      const emp = requireRole(req, res, ['employer']);
      if (!emp) return;
      if (!(await v2Ready(pool))) return respondError(res, 503, 'Employer accounts are not switched on yet.');
      const prof = (await pool.query('SELECT company, website, about, trusted FROM employer_profiles WHERE user_id = $1', [emp.id])).rows[0] || null;
      const posts = (await pool.query(`SELECT ${COLUMNS_V2}, updated_at FROM opportunities WHERE posted_by = $1 ORDER BY created_at DESC`, [emp.id])).rows;
      return respondSuccess(res, 200, { data: { profile: prof, posts } });
    }
    if (req.method === 'POST' && ['post', 'update', 'close', 'save-profile'].includes((req.body || {}).action)) {
      const emp = requireRole(req, res, ['employer']);
      if (!emp) return;
      if (!(await v2Ready(pool))) return respondError(res, 503, 'Employer accounts are not switched on yet.');
      const body = req.body || {};
      const prof = (await pool.query('SELECT company, trusted FROM employer_profiles WHERE user_id = $1', [emp.id])).rows[0];
      if (!prof) return respondError(res, 403, 'This account is not set up as an employer.');
      if (body.action === 'save-profile') {
        const company = String(body.company || '').trim().slice(0, 160);
        const link = cleanLink(body.website);
        if (!company) return respondError(res, 400, 'Add your company or organisation name.');
        if (!link.ok) return respondError(res, 400, 'The website must start with http:// or https://');
        await pool.query('UPDATE employer_profiles SET company = $2, website = $3, about = $4 WHERE user_id = $1', [emp.id, company, link.value, String(body.about || '').trim().slice(0, 1000) || null]);
        return respondSuccess(res, 200, { ok: true });
      }
      if (body.action === 'close') {
        const done = await pool.query(`UPDATE opportunities SET status = 'archived', updated_at = CURRENT_TIMESTAMP WHERE id = $1 AND posted_by = $2 RETURNING id`, [body.id, emp.id]);
        if (!done.rows[0]) return respondError(res, 404, 'Post not found');
        return respondSuccess(res, 200, { ok: true });
      }
      const { fields, error } = cleanJob(body);
      if (error) return respondError(res, 400, error);
      const chapterId = (await pool.query('SELECT chapter_id FROM users WHERE id = $1', [emp.id])).rows[0]?.chapter_id;
      if (!chapterId) return respondError(res, 400, 'Your account is not linked to a chapter yet. Please contact the team.');
      const status = prof.trusted ? 'published' : 'pending';
      if (body.action === 'update') {
        const keys = Object.keys(fields);
        const sets = keys.map((k, i) => `${k} = $${i + 3}`).join(', ');
        const done = await pool.query(
          `UPDATE opportunities SET ${sets}, organisation = $${keys.length + 3}, status = '${status}', reject_note = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = $1 AND posted_by = $2 RETURNING id`,
          [body.id, emp.id, ...keys.map(k => fields[k]), prof.company]);
        if (!done.rows[0]) return respondError(res, 404, 'Post not found');
        return respondSuccess(res, 200, { ok: true, status });
      }
      const recent = Number((await pool.query(`SELECT COUNT(*)::int AS n FROM opportunities WHERE posted_by = $1 AND created_at > NOW() - INTERVAL '1 day'`, [emp.id])).rows[0].n);
      if (recent >= DAILY_POST_LIMIT) return respondError(res, 429, `You can post up to ${DAILY_POST_LIMIT} roles a day. Please try again tomorrow.`);
      const oppId = uuidv4();
      await pool.query(
        `INSERT INTO opportunities (id, chapter_id, posted_by, title, kind, organisation, description, link, location, deadline, status, pay_type, pay_detail, hours, work_mode, adults_only, apply_email)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
        [oppId, chapterId, emp.id, fields.title, fields.kind, prof.company, fields.description, fields.link, fields.location, fields.deadline, status,
         fields.pay_type, fields.pay_detail, fields.hours, fields.work_mode, fields.adults_only, fields.apply_email]);
      if (status === 'published') await postUpdate(pool, { type: 'job', refId: oppId, chapterId, authorId: emp.id, data: { id: oppId, title: fields.title, kind: fields.kind, company: prof.company, payType: fields.pay_type, payDetail: fields.pay_detail, workMode: fields.work_mode, hours: fields.hours, deadline: fields.deadline } });
      return respondSuccess(res, 201, { id: oppId, status });
    }

    // ---- Admin side: the approval queue ----
    if (req.method === 'GET' && req.query.jobs) {
      const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
      if (!admin) return;
      if (!canActOnChapter(admin, req.query.chapterId)) return respondError(res, 403, 'You can only view opportunities in your own chapter');
      if (!(await v2Ready(pool))) return respondSuccess(res, 200, { data: [], setup: false });
      const st = ['pending', 'published', 'declined', 'archived'].includes(req.query.status) ? req.query.status : null;
      const r = await pool.query(
        `SELECT o.id, o.title, o.kind, o.description, o.pay_type, o.pay_detail, o.hours, o.work_mode, o.location, o.link, o.apply_email, o.deadline, o.adults_only,
                o.status, o.reject_note, o.created_at, o.posted_by,
                ep.company, ep.website, ep.about, ep.trusted, u.first_name, u.last_name, u.email
           FROM opportunities o
           JOIN employer_profiles ep ON ep.user_id = o.posted_by
           JOIN users u ON u.id = o.posted_by
          WHERE o.chapter_id = $1 ${st ? 'AND o.status = $2' : ''}
          ORDER BY (o.status = 'pending') DESC, o.created_at DESC LIMIT 200`, st ? [req.query.chapterId, st] : [req.query.chapterId]);
      return respondSuccess(res, 200, { data: r.rows, setup: true });
    }
    if (req.method === 'POST' && ['decide', 'set-trusted'].includes((req.body || {}).action)) {
      const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
      if (!admin) return;
      if (!(await v2Ready(pool))) return respondError(res, 409, 'Run database/migrations/employers_v1.sql in Supabase first.');
      const body = req.body || {};
      if (body.action === 'set-trusted') {
        const ep = (await pool.query('SELECT u.chapter_id FROM employer_profiles ep JOIN users u ON u.id = ep.user_id WHERE ep.user_id = $1', [body.userId])).rows[0];
        if (!ep) return respondError(res, 404, 'Employer not found');
        if (!canActOnChapter(admin, ep.chapter_id)) return respondError(res, 403, 'You can only manage employers in your own chapter');
        await pool.query('UPDATE employer_profiles SET trusted = $2 WHERE user_id = $1', [body.userId, body.trusted === true]);
        return respondSuccess(res, 200, { ok: true });
      }
      const job = (await pool.query(`SELECT o.id, o.chapter_id, o.title, o.kind, o.posted_by, o.pay_type, o.pay_detail, o.work_mode, o.hours, o.deadline, (SELECT company FROM employer_profiles ep WHERE ep.user_id = o.posted_by) AS company FROM opportunities o WHERE o.id = $1`, [body.id])).rows[0];
      if (!job) return respondError(res, 404, 'Post not found');
      if (!canActOnChapter(admin, job.chapter_id)) return respondError(res, 403, 'You can only manage opportunities in your own chapter');
      if (!['published', 'declined'].includes(body.status)) return respondError(res, 400, 'Approve or decline');
      const note = String(body.note || '').trim().slice(0, 500) || null;
      if (body.status === 'declined' && !note) return respondError(res, 400, 'Add a short reason so the employer knows what to fix.');
      await pool.query(`UPDATE opportunities SET status = $2, reject_note = $3, decided_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = $1`, [job.id, body.status, body.status === 'declined' ? note : null]);
      if (body.status === 'published' && body.trust === true && job.posted_by) await pool.query('UPDATE employer_profiles SET trusted = TRUE WHERE user_id = $1', [job.posted_by]);
      if (body.status === 'published') await postUpdate(pool, { type: 'job', refId: job.id, chapterId: job.chapter_id, authorId: admin.id, data: { id: job.id, title: job.title, kind: job.kind, company: job.company, payType: job.pay_type, payDetail: job.pay_detail, workMode: job.work_mode, hours: job.hours, deadline: job.deadline } });
      if (job.posted_by) {
        if (body.status === 'published') await mailEmployer(pool, job.posted_by, 'Your role is live on Venture Built', 'Your role is live', `<p>"${esc(job.title)}" has been approved and students can see it now.</p>`);
        else await mailEmployer(pool, job.posted_by, 'Your role needs a change', 'Your role was not approved yet', `<p>"${esc(job.title)}" was not approved.</p><p><b>Why:</b> ${esc(note)}</p><p>Edit it in the hub and send it again.</p>`);
      }
      return respondSuccess(res, 200, { ok: true });
    }

    if (req.method === 'GET' && req.query.all) {
      const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
      if (!admin) return;
      if (!canActOnChapter(admin, req.query.chapterId)) {
        return respondError(res, 403, 'You can only view opportunities in your own chapter');
      }
      const r = await pool.query(
        `SELECT ${COLUMNS} FROM opportunities WHERE chapter_id = $1 ORDER BY created_at DESC`,
        [req.query.chapterId]
      );
      return respondSuccess(res, 200, { data: r.rows });
    }

    if (req.method === 'GET') {
      const user = requireAuth(req, res);
      if (!user) return;
      if (!user.chapterId) return respondSuccess(res, 200, { data: [] });
      // Published and not past its deadline; soonest deadline first, open-ended last.
      const ready = await v2Ready(pool);
      const r = await pool.query(
        `SELECT ${ready ? COLUMNS_V2 + `, (SELECT ep.company FROM employer_profiles ep WHERE ep.user_id = opportunities.posted_by) AS employer_company,
                (SELECT ep.trusted FROM employer_profiles ep WHERE ep.user_id = opportunities.posted_by) AS employer_verified` : COLUMNS}
         FROM opportunities
         WHERE chapter_id = $1 AND status = 'published'
           AND (deadline IS NULL OR deadline >= CURRENT_DATE)
           ${ready ? `AND (deadline IS NOT NULL OR NOT EXISTS (SELECT 1 FROM employer_profiles ep WHERE ep.user_id = opportunities.posted_by) OR created_at > NOW() - INTERVAL '60 days')` : ''}
         ORDER BY deadline ASC NULLS LAST, created_at DESC`,
        [user.chapterId]
      );
      return respondSuccess(res, 200, { data: r.rows });
    }

    if (req.method === 'POST') {
      const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
      if (!admin) return;
      const chapterId = (req.body || {}).chapterId;
      if (!chapterId) return respondError(res, 400, 'chapterId is required');
      if (!canActOnChapter(admin, chapterId)) {
        return respondError(res, 403, 'You can only post opportunities in your own chapter');
      }
      const { fields, error } = cleanFields(req.body, false);
      if (error) return respondError(res, 400, error);
      const oppId = uuidv4();
      await pool.query(
        `INSERT INTO opportunities (id, chapter_id, posted_by, title, kind, organisation, description, link, location, deadline)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [oppId, chapterId, admin.id, fields.title, fields.kind, fields.organisation, fields.description, fields.link, fields.location, fields.deadline]
      );
      await postUpdate(pool, { type: ['paid_job', 'internship', 'volunteer', 'freelance'].includes(fields.kind) ? 'job' : 'opportunity', refId: oppId, chapterId, authorId: admin.id,
        data: { id: oppId, title: fields.title, kind: fields.kind, company: fields.organisation, organisation: fields.organisation, description: fields.description, deadline: fields.deadline } });
      return respondSuccess(res, 201, { id: oppId });
    }

    if ((req.method === 'PATCH' || req.method === 'DELETE') && id) {
      const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
      if (!admin) return;
      const found = await pool.query('SELECT chapter_id FROM opportunities WHERE id = $1', [id]);
      if (found.rows.length === 0) return respondError(res, 404, 'Opportunity not found');
      if (!canActOnChapter(admin, found.rows[0].chapter_id)) {
        return respondError(res, 403, 'You can only manage opportunities in your own chapter');
      }

      if (req.method === 'DELETE') {
        await pool.query('DELETE FROM opportunities WHERE id = $1', [id]);
        return respondSuccess(res, 200, { ok: true });
      }

      const body = req.body || {};
      const { fields, error } = cleanFields(body, true);
      if (error) return respondError(res, 400, error);
      if ('status' in body) {
        if (!['published', 'archived', 'pending', 'declined'].includes(body.status)) return respondError(res, 400, 'Invalid status');
        fields.status = body.status;
      }
      const keys = Object.keys(fields);
      if (keys.length === 0) return respondError(res, 400, 'Nothing to update');
      const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(', ');
      await pool.query(
        `UPDATE opportunities SET ${sets}, updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
        [id, ...keys.map(k => fields[k])]
      );
      return respondSuccess(res, 200, { ok: true });
    }

    return respondError(res, 404, 'Not found');
  } catch (e) {
    if (isMissingTable(e)) {
      if (req.method === 'GET' && !req.query.all) return respondSuccess(res, 200, { data: [] });
      return respondError(res, 503, "Opportunities aren't available yet. Please check back soon.");
    }
    throw e;
  }
}

module.exports = { handle };
