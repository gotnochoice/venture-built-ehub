const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { hasColumns } = require('./schemaCheck');
const { gatingCohort, forgetGate } = require('./onboardingGate');

// The Cohort onboarding checklist. Needs backend/cohort_onboarding_v1.sql.
//   MEMBER  GET  ?status=1                       what is required of me, my saved answers, what is still missing
//           POST {action:'save', part, data}     save a part as a draft: part = product | commitments | expectations | follow
//           POST {action:'submit'}               finish: only works when every part is complete
//           (Part 1, the profile, is saved through PATCH /v1/profile)
//   ADMIN   GET  ?admin=1&cohortId=...           every member of the cohort: parts done, answers, due time
//           POST {action:'set-required', cohortId, on}        turn the checklist on or off for a cohort
//           POST {action:'waive', cohortId, userId, on}       let someone in without finishing (or take it back)

const NOT_READY = 'The cohort checklist is not switched on yet. Run backend/cohort_onboarding_v1.sql in Supabase.';
const DUE_HOURS = 24;

const PRODUCT_FIELDS = {
  product_name: 100, one_liner: 200, problem: 600, solution: 600, target_market: 400, competitors: 600,
  stage: 20, revenue_model: 400, traction: 600, team: 600, deck_url: 500,
};
const STAGES = ['idea', 'prototype', 'live'];
// "I follow you" ticks (we cannot check them, so they are self-reported). Stored beside the commitments.
const FOLLOW_KEYS = ['f_linkedin', 'f_instagram', 'f_x'];
const COMMIT_KEYS = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9'];
const EXPECT_KEYS = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8'];
const has = (v, n = 2) => typeof v === 'string' && v.trim().length >= n;

// Work out which parts are finished from the raw rows.
function evaluate({ u, p, o }) {
  const prof = p || {}, prod = (o && o.product) || {}, com = (o && o.commitments) || {}, exp = (o && o.expectations) || {};
  const miss1 = [];
  if (!has(u.first_name, 1) || !has(u.last_name, 1)) miss1.push('your full name');
  if (!has(prof.phone, 7)) miss1.push('your phone or WhatsApp number');
  if (!has(prof.school)) miss1.push('your school');
  if (!has(prof.department)) miss1.push('your department');
  if (!has(prof.year_level, 1)) miss1.push('your level');
  if (!has(prof.profile_image_url, 8)) miss1.push('a profile photo');
  if (!has(prof.linkedin_url, 8)) miss1.push('your LinkedIn');
  FOLLOW_KEYS.forEach(k => { if (com[k] !== true) miss1.push('tick that you follow us on ' + ({ f_linkedin: 'LinkedIn', f_instagram: 'Instagram', f_x: 'X' })[k]); });
  const miss2 = [];
  const need2 = [['product_name', 'the product name', 2], ['one_liner', 'a one-line description'], ['problem', 'the problem'], ['solution', 'your solution'], ['target_market', 'your target market'],
    ['competitors', 'your competitors and what is different'], ['revenue_model', 'how it makes money'], ['traction', 'your traction so far'], ['team', 'your team and their roles']];
  need2.forEach(([k, label, n]) => { if (!has(prod[k], n || 3)) miss2.push(label); });
  if (!STAGES.includes(prod.stage)) miss2.push('your stage');
  if (!has(prod.deck_url, 8)) miss2.push('your deck or one-page summary (PDF)');
  const miss3 = COMMIT_KEYS.filter(k => com[k] !== true).length ? [`${COMMIT_KEYS.filter(k => com[k] !== true).length} commitment${COMMIT_KEYS.filter(k => com[k] !== true).length === 1 ? '' : 's'} not ticked`] : [];
  const miss4 = [];
  EXPECT_KEYS.forEach(k => { if (k === 'q6' ? !['yes', 'no'].includes(exp.q6) : !has(exp[k])) miss4.push('question ' + k.slice(1)); });
  return [
    { key: 'profile', title: 'Account and profile', done: !miss1.length, missing: miss1 },
    { key: 'product', title: 'Your product', done: !miss2.length, missing: miss2 },
    { key: 'commitments', title: 'Commitments', done: !miss3.length, missing: miss3 },
    { key: 'expectations', title: 'Expectation sheet', done: !miss4.length, missing: miss4 },
  ];
}

const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
function cleanProduct(d) {
  const out = {};
  for (const [k, max] of Object.entries(PRODUCT_FIELDS)) {
    if (!(k in d)) continue;
    let v = clean(d[k], max);
    if (k === 'stage' && v && !STAGES.includes(v)) v = '';
    if (k === 'deck_url' && v && !/^https:\/\//i.test(v)) v = '';
    out[k] = v;
  }
  return out;
}
const cleanFollow = (d) => Object.fromEntries(FOLLOW_KEYS.filter(k => k in d).map(k => [k, d[k] === true]));
const cleanCommitments = (d) => Object.fromEntries(COMMIT_KEYS.filter(k => k in d).map(k => [k, d[k] === true]));
function cleanExpect(d) {
  const out = {};
  EXPECT_KEYS.forEach(k => { if (!(k in d)) return; out[k] = k === 'q6' ? (['yes', 'no'].includes(d[k]) ? d[k] : '') : clean(d[k], 1500); });
  return out;
}

async function ready(pool) {
  return hasColumns(pool, 'cohort_onboarding', ['user_id', 'cohort_id', 'product']) && hasColumns(pool, 'cohorts', ['onboarding_required'])
    && hasColumns(pool, 'profiles', ['phone', 'school']);
}

async function loadFor(pool, userId, cohortId) {
  const u = (await pool.query('SELECT id, first_name, last_name, email FROM users WHERE id = $1', [userId])).rows[0];
  const p = (await pool.query('SELECT phone, school, department, year_level, profile_image_url, linkedin_url, website_url FROM profiles WHERE user_id = $1', [userId])).rows[0] || {};
  const o = (await pool.query('SELECT * FROM cohort_onboarding WHERE user_id = $1 AND cohort_id = $2', [userId, cohortId])).rows[0] || null;
  return { u, p, o };
}

async function handle(req, res) {
  const pool = getPool();
  const q = req.query || {}, body = req.body || {};
  try {
    // ------------------------------ admin ------------------------------
    if ((req.method === 'GET' && q.admin) || (req.method === 'POST' && ['set-required', 'waive'].includes(body.action))) {
      const admin = requireRole(req, res, ['super_admin', 'chapter_admin']); if (!admin) return;
      if (!(await ready(pool))) return respondError(res, 503, NOT_READY);
      const cohortId = q.cohortId || body.cohortId;
      const co = (await pool.query('SELECT id, chapter_id, name, kind, onboarding_required FROM cohorts WHERE id = $1', [cohortId])).rows[0];
      if (!co) return respondError(res, 404, 'Cohort not found');
      if (!canActOnChapter(admin, co.chapter_id)) return respondError(res, 403, 'You can only use your own chapter');
      if (req.method === 'POST' && body.action === 'set-required') {
        if (co.kind !== 'program') return respondError(res, 400, 'The checklist is for Cohorts, not the Club track.');
        await pool.query('UPDATE cohorts SET onboarding_required = $2 WHERE id = $1', [co.id, body.on === true]);
        forgetGate();
        return respondSuccess(res, 200, { data: { on: body.on === true } });
      }
      if (req.method === 'POST') {
        const m = (await pool.query(`SELECT 1 FROM memberships WHERE cohort_id = $1 AND user_id = $2 AND status IN ('admitted', 'graduated')`, [co.id, body.userId])).rows[0];
        if (!m) return respondError(res, 400, 'That person is not in this cohort.');
        if (body.on === false) await pool.query('UPDATE cohort_onboarding SET waived_at = NULL, waived_by = NULL, updated_at = NOW() WHERE user_id = $1 AND cohort_id = $2', [body.userId, co.id]);
        else await pool.query(
          `INSERT INTO cohort_onboarding (user_id, cohort_id, waived_at, waived_by) VALUES ($1, $2, NOW(), $3)
           ON CONFLICT (user_id, cohort_id) DO UPDATE SET waived_at = NOW(), waived_by = EXCLUDED.waived_by, updated_at = NOW()`, [body.userId, co.id, admin.id]);
        forgetGate(body.userId);
        return respondSuccess(res, 200, { data: { ok: true } });
      }
      const rows = (await pool.query(
        `SELECT u.id, u.first_name, u.last_name, u.email, m.decided_at, m.created_at AS joined_at,
                p.phone, p.school, p.department, p.year_level, p.profile_image_url, p.linkedin_url, p.website_url,
                o.product, o.commitments, o.expectations, o.completed_at, o.waived_at
         FROM memberships m JOIN users u ON u.id = m.user_id
         LEFT JOIN profiles p ON p.user_id = u.id
         LEFT JOIN cohort_onboarding o ON o.user_id = u.id AND o.cohort_id = m.cohort_id
         WHERE m.cohort_id = $1 AND m.status IN ('admitted', 'graduated') ORDER BY u.first_name, u.last_name`, [co.id])).rows;
      const data = rows.map(r => {
        const parts = evaluate({ u: r, p: r, o: r.product ? r : null });
        const since = new Date(r.decided_at || r.joined_at).getTime();
        return { id: r.id, name: `${r.first_name} ${r.last_name}`.trim(), email: r.email, parts: parts.map(x => ({ key: x.key, done: x.done })),
          completed: !!r.completed_at, waived: !!r.waived_at, dueAt: new Date(since + DUE_HOURS * 3600 * 1000).toISOString(),
          profile: { phone: r.phone, school: r.school, department: r.department, level: r.year_level, photo: r.profile_image_url, linkedin: r.linkedin_url, other: r.website_url },
          product: r.product || {}, commitments: r.commitments || {}, expectations: r.expectations || {} };
      });
      return respondSuccess(res, 200, { data: { cohort: co.name, required: !!co.onboarding_required, people: data } });
    }

    // ------------------------------ member ------------------------------
    const user = requireAuth(req, res); if (!user) return;
    if (!(await ready(pool))) {
      if (req.method === 'GET') return respondSuccess(res, 200, { data: { required: false } });   // nothing is switched on: nothing is locked
      return respondError(res, 503, NOT_READY);
    }
    const gate = await gatingCohort(pool, user.id);

    if (req.method === 'GET') {
      if (!gate) return respondSuccess(res, 200, { data: { required: false } });
      const { u, p, o } = await loadFor(pool, user.id, gate.id);
      const parts = evaluate({ u, p, o });
      const since = new Date(gate.decided_at || gate.created_at).getTime();
      return respondSuccess(res, 200, { data: {
        required: true, cohort: { id: gate.id, name: gate.name }, dueAt: new Date(since + DUE_HOURS * 3600 * 1000).toISOString(),
        parts, complete: parts.every(x => x.done),
        profile: { firstName: u.first_name, lastName: u.last_name, phone: p.phone || '', school: p.school || '', department: p.department || '', level: p.year_level || '',
          photo: p.profile_image_url || '', linkedin: p.linkedin_url || '', other: p.website_url || '' },
        product: (o && o.product) || {}, commitments: (o && o.commitments) || {}, expectations: (o && o.expectations) || {},
      } });
    }
    if (req.method !== 'POST') return respondError(res, 404, 'Not found');
    if (!gate) return respondError(res, 409, 'There is no checklist to fill in.');

    if (body.action === 'save') {
      const map = { follow: ['commitments', cleanFollow], product: ['product', cleanProduct], commitments: ['commitments', cleanCommitments], expectations: ['expectations', cleanExpect] };
      const spec = map[body.part]; if (!spec) return respondError(res, 400, 'Unknown part.');
      const [col, fn] = spec;
      const data = fn(body.data && typeof body.data === 'object' ? body.data : {});
      await pool.query(
        `INSERT INTO cohort_onboarding (user_id, cohort_id, ${col}) VALUES ($1, $2, $3::jsonb)
         ON CONFLICT (user_id, cohort_id) DO UPDATE SET ${col} = cohort_onboarding.${col} || EXCLUDED.${col}, updated_at = NOW()`, [user.id, gate.id, JSON.stringify(data)]);
      const { u, p, o } = await loadFor(pool, user.id, gate.id);
      return respondSuccess(res, 200, { data: { parts: evaluate({ u, p, o }) } });
    }
    if (body.action === 'submit') {
      const { u, p, o } = await loadFor(pool, user.id, gate.id);
      const parts = evaluate({ u, p, o });
      const open = parts.filter(x => !x.done);
      if (open.length) return res.status(400).json({ error: `Still to do: ${open.map(x => x.title + ' (' + x.missing.join(', ') + ')').join('; ')}.`, parts });
      await pool.query(
        `INSERT INTO cohort_onboarding (user_id, cohort_id, completed_at) VALUES ($1, $2, NOW())
         ON CONFLICT (user_id, cohort_id) DO UPDATE SET completed_at = NOW(), updated_at = NOW()`, [user.id, gate.id]);
      forgetGate(user.id);
      return respondSuccess(res, 200, { data: { ok: true } });
    }
    return respondError(res, 404, 'Not found');
  } catch (e) {
    if (e && e.code === '42P01') return respondError(res, 503, NOT_READY);
    throw e;
  }
}

module.exports = { handle, evaluate };
