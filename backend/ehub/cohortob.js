const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { hasColumns } = require('./schemaCheck');
const { gatingCohort, forgetGate } = require('./onboardingGate');
const { sendEmail, emailConfigured, layout, esc, SITE_URL } = require('../email');

// The Cohort onboarding checklist. Needs database/migrations/cohort_onboarding_v1.sql.
//   MEMBER  GET  ?status=1                       what is required of me, my saved answers, what is still missing
//           POST {action:'save', part, data}     save a part as a draft: part = product | commitments | expectations | follow
//           POST {action:'submit'}               finish: only works when every part is complete
//           (Part 1, the profile, is saved through PATCH /v1/profile)
//   ADMIN   GET  ?admin=1&cohortId=...           every member of the cohort: parts done, answers, due time
//           POST {action:'set-required', cohortId, on}        turn the checklist on or off for a cohort
//           POST {action:'waive', cohortId, userId, on}       let someone in without finishing (or take it back)

const NOT_READY = 'The cohort checklist is not switched on yet. Run database/migrations/cohort_onboarding_v1.sql in Supabase.';
const DUE_HOURS = 24;

const PRODUCT_FIELDS = {
  product_name: 100, one_liner: 200, problem: 600, solution: 600, target_market: 400, competitors: 600,
  stage: 20, revenue_model: 400, traction: 600, team: 600, deck_url: 500,
};
const STAGES = ['idea', 'prototype', 'live'];
// Most Club members are not building anything yet, so "where are you" has more honest answers for them.
const CLUB_STAGES = ['curious', 'idea', 'prototype', 'team'];
// The Club questions in the order members see them: [stored key, minimum characters, minimum words]. q8 (anything else) is optional.
// Only two written answers are required now (q2: what they want to have learned or built by the summit; q4: why they want to pitch, or why not yet).
// "Where are you", "what might slow you down" and "do you want a shot at pitching" are one-tap questions. How they will handle what slows them (q3) and
// anything else (q8) are optional. q1 and q5 are no longer asked; older answers stay saved.
const CLUB_Q_ORDER = [['q2', 20, 4], ['q4', 15, 3]];
const WHERE_ANSWERS = ['curious', 'idea', 'building'];
const PITCH_ANSWERS = ['yes', 'maybe', 'not_yet'];
// Asked of every Club member now that the Club is open to everyone: what they want from it, the hours a week they can give it, and how
// they found us. One-tap answers. Older Club members who finished before these existed are not asked again.
const GOAL_ANSWERS = ['learn', 'idea', 'cofounder', 'network', 'pitch', 'jobs'];
const HOURS_WEEK = ['1-2', '3-5', '6-10', '10+'];
const HEARD_ANSWERS = ['instagram', 'whatsapp', 'friend', 'campus', 'linkedin', 'other'];
const SLOW_ANSWERS = ['data', 'time', 'work', 'other'];
// "I follow you" ticks (we cannot check them, so they are self-reported). Stored beside the commitments.
const FOLLOW_KEYS = ['f_linkedin', 'f_instagram', 'f_x'];
const COMMIT_KEYS = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9'];
// Times that work for the physical classes: day + part of the day, picked as chips (for example 'fri-3' is Friday at 3pm).
const DAYS = ['fri'], PERIODS = ['3', '4', '5'];   // the physical classes are on Fridays, starting at 3pm, 4pm or 5pm
const TIME_SLOTS = DAYS.flatMap(d => PERIODS.map(x => `${d}-${x}`));
const MIN_TIMES = 2;
// What a member can give back as a volunteer: skills, hours a week, and resources. Admins use these to build groups.
const VOL_SKILLS = ['design', 'social', 'video', 'writing', 'events', 'ushering', 'speaking', 'tech', 'research', 'partners', 'finance', 'outreach'];
const VOL_HOURS = ['1-2', '3-5', '6-10', '10+'];
const VOL_RESOURCES = ['venue', 'equipment', 'speakers', 'sponsors', 'transport', 'contacts', 'other'];
const HOURS_GUESS = { '1-2': 1.5, '3-5': 4, '6-10': 8, '10+': 12 };      // for "about N hours a week" totals
// The volunteer groups, and which skills point to which. Admins can still type any group name.
const GROUPS = [
  ['Design & Content', ['design', 'social', 'video', 'writing']],
  ['Events & Logistics', ['events', 'ushering', 'speaking']],
  ['Tech & Product', ['tech', 'research']],
  ['Partnerships & Sponsors', ['partners', 'finance']],
  ['Community & Outreach', ['outreach']],
];
const EXPECT_KEYS = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8'];
// The Club class is online, so its checklist is shorter: no Friday times at Opolo Hub, no volunteer part, fewer product fields.
const CLUB_COMMIT_KEYS = ['c1', 'c2', 'c3', 'c4', 'c5'];
const STUDY_TIMES = ['morning', 'afternoon', 'evening', 'night'];
const NET_ANSWERS = ['yes', 'sometimes', 'no'];
const variantOf = (kind) => (kind === 'club_track' ? 'club' : 'cohort');
const has = (v, n = 2) => typeof v === 'string' && v.trim().length >= n;

// An answer has to make sense, not just fill the box: long enough, enough words, real letters, and not a placeholder
// ("test", "N/A", "asdf asdf", "aaaa"). Returns 'empty' | 'weak' | 'ok'.
const JUNK = /^(n\/?a|na|none|nil|nothing|idk|test|testing|asdf+g*|qwerty.*|lorem.*|sample|abc+|xyz|xxx+|ok|okay|yes|no|nope|nah|same|hello|hi|hey|\.+|-+|\?+|\d+)$/i;
function judge(v, min, words) {
  const t = String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  if (!t) return 'empty';
  if (t.length < min) return 'weak';
  const w = t.split(' ').filter(x => /[a-z0-9]/i.test(x));
  if (w.length < words) return 'weak';
  if (!/[a-z]/i.test(t)) return 'weak';
  if (JUNK.test(t.replace(/[.!?,\s]+$/, ''))) return 'weak';
  const letters = t.toLowerCase().replace(/[^a-z]/g, '');
  if (letters.length >= 4 && new Set(letters).size <= 3) return 'weak';                                  // aaaa, abab
  if (w.length >= 3 && new Set(w.map(x => x.toLowerCase())).size < 2) return 'weak';                       // test test test
  if (letters.length >= 20 && (letters.match(/[aeiouy]/g) || []).length / letters.length < 0.15) return 'weak';   // keyboard mashing
  return 'ok';
}
const NEGATIVE = /^(no|none|nil|nothing( else)?|nope|nothing more|not really)[.! ]*$/i;
// Push a "missing" line: the label alone if blank, with a hint if there is something but it does not count.
function need(list, state, label) { if (state === 'empty') list.push(label); else if (state === 'weak') list.push(label + ' (a real answer, in your own words)'); }

// Work out which parts are finished from the raw rows.
function evaluate({ u, p, o }, variant = 'cohort') {
  const club = variant === 'club';
  const prof = p || {}, prod = (o && o.product) || {}, com = (o && o.commitments) || {}, exp = (o && o.expectations) || {};
  const miss1 = [];
  if (!has(u.first_name, 1) || !has(u.last_name, 1)) miss1.push('your full name');
  const digits = String(prof.phone || '').replace(/\D/g, '').length;
  if (!String(prof.phone || '').trim()) miss1.push('your phone or WhatsApp number'); else if (digits < 7) miss1.push('your phone or WhatsApp number (a real number)');
  need(miss1, judge(prof.school, 3, 1), 'your school');
  need(miss1, judge(prof.department, 3, 1), 'your department');
  const lv = String(prof.year_level || '').trim();
  if (!lv) miss1.push('your level'); else if (!(/\d/.test(lv) || judge(lv, 3, 1) === 'ok')) miss1.push('your level (for example 300L)');
  // The Club asks for these later, as optional "stand out" items; a cohort needs them before it can start.
  const x1 = [], x4 = [], sink1 = club ? x1 : miss1;
  if (!has(prof.profile_image_url, 8)) sink1.push('a profile photo');
  if (!has(prof.linkedin_url, 8)) sink1.push('your LinkedIn');
  FOLLOW_KEYS.forEach(k => { if (com[k] !== true) sink1.push('tick that you follow us on ' + ({ f_linkedin: 'LinkedIn', f_instagram: 'Instagram', f_x: 'X' })[k]); });
  const miss2 = [];
  // The Club only needs the basics of what they are building; the rest (solution, competitors, money, traction, team, deck) is optional.
  const productRules = club
    ? [['problem', 'a problem you care about, or what you would like to build', 25, 4]]
    : [['product_name', 'a name for your idea', 2, 1], ['one_liner', 'a one-line description', 15, 3], ['problem', 'the problem you are solving', 25, 4], ['solution', 'your solution', 25, 4],
       ['target_market', 'who it is for', 10, 2]];   // competitors, money, traction, team and a deck are added later
  productRules.forEach(([k, label, min, words]) => need(miss2, judge(prod[k], min, words), label));
  if (!(club ? CLUB_STAGES.includes(prod.stage) || STAGES.includes(prod.stage) : STAGES.includes(prod.stage))) miss2.push(club ? 'which of the options fits you best' : 'your stage');
  const unticked = (club ? CLUB_COMMIT_KEYS : COMMIT_KEYS).filter(k => com[k] !== true).length;
  const miss3 = unticked ? [`${unticked} commitment${unticked === 1 ? '' : 's'} not ticked`] : [];
  const miss4 = [];
  if (club) {
    // One merged part for the Club: the commitments plus a few quick taps and two short answers.
    if (unticked) miss4.push(`${unticked} commitment${unticked === 1 ? '' : 's'} not ticked`);
    const study = Array.isArray(exp.study) ? exp.study.filter(t => STUDY_TIMES.includes(t)) : [];
    if (!study.length) x4.push('pick when you usually study (so we can time your reminders)');
    if (!NET_ANSWERS.includes(exp.net)) x4.push('whether you can watch videos online with enough data');
    // A tap, or (for people who answered before the taps existed) the older written answer.
    if (!WHERE_ANSWERS.includes(exp.where) && judge(exp.q5, 15, 3) !== 'ok') miss4.push('where you are with building');
    if (!PITCH_ANSWERS.includes(exp.pitch)) x4.push('whether you want a shot at pitching');
    // Someone who already finished the checklist is not sent back to answer these.
    if (!(o && o.completed_at)) {
      const goals = Array.isArray(exp.goals) ? exp.goals.filter(k => GOAL_ANSWERS.includes(k)) : [];
      if (!goals.length) miss4.push('what you want from the Club (pick at least one)');
      if (!HOURS_WEEK.includes(exp.study_hours)) miss4.push('how many hours a week you can give');
      if (!HEARD_ANSWERS.includes(exp.heard)) x4.push('how you heard about us');
    }
    const slow = Array.isArray(exp.slow) ? exp.slow.filter(k => SLOW_ANSWERS.includes(k)) : [];
    if (!slow.length && judge(exp.q3, 20, 4) !== 'ok') x4.push('what might slow you down');
    const LABELS = { q2: "what you want to have learned or built by next year's summit", q4: 'why you want to pitch (or why not yet)' };
    CLUB_Q_ORDER.forEach(([k, min, words]) => {
      const st = judge(exp[k], min, words);
      if (st === 'empty') x4.push(LABELS[k]); else if (st === 'weak') x4.push(LABELS[k] + ' (a real answer, in your own words)');
    });
    return [
      { key: 'profile', title: 'Account and profile', done: !miss1.length, missing: miss1, extras: x1 },
      { key: 'product', title: 'What you are building', done: !miss2.length, missing: miss2, optional: true },
      { key: 'expectations', title: 'About you and the Club', done: !miss4.length, missing: miss4, extras: x4 },
    ];
  }
  const times = Array.isArray(exp.times) ? exp.times.filter(t => TIME_SLOTS.includes(t)) : [];
  if (times.length < MIN_TIMES) miss4.push(`pick at least ${MIN_TIMES} times that work for the physical classes`);
  const skills = Array.isArray(exp.vol_skills) ? exp.vol_skills.filter(k => VOL_SKILLS.includes(k)) : [];
  if (!skills.length) miss4.push('pick at least one thing you can do as a volunteer');
  if (!VOL_HOURS.includes(exp.vol_hours)) miss4.push('how many hours a week you can give as a volunteer');
  const rules = { q1: [15, 3], q2: [20, 4], q3: [20, 4], q4: [15, 3], q5: [15, 3], q7: [15, 3] };
  EXPECT_KEYS.forEach(k => {
    if (k === 'q6') { if (!['yes', 'no'].includes(exp.q6)) miss4.push('question 6'); return; }
    if (k === 'q8') { const t = String(exp.q8 || '').trim(); if (!t) miss4.push('question 8'); else if (!NEGATIVE.test(t) && judge(t, 10, 2) !== 'ok') miss4.push('question 8 (a real answer, or just "No")'); return; }
    const st = judge(exp[k], rules[k][0], rules[k][1]);
    if (st === 'empty') miss4.push('question ' + k.slice(1)); else if (st === 'weak') miss4.push('question ' + k.slice(1) + ' (a real answer, in your own words)');
  });
  return [
    { key: 'profile', title: 'Account and profile', done: !miss1.length, missing: miss1 },
    { key: 'product', title: 'Your idea', done: !miss2.length, missing: miss2, optional: true },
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
    if (k === 'stage' && v && !STAGES.includes(v) && !CLUB_STAGES.includes(v)) v = '';
    if (k === 'deck_url' && v && !/^https:\/\//i.test(v)) v = '';
    out[k] = v;
  }
  return out;
}
const cleanFollow = (d) => Object.fromEntries(FOLLOW_KEYS.filter(k => k in d).map(k => [k, d[k] === true]));
const cleanCommitments = (d) => Object.fromEntries(COMMIT_KEYS.filter(k => k in d).map(k => [k, d[k] === true]));
function cleanExpect(d) {
  const out = {};
  if (Array.isArray(d.vol_skills)) out.vol_skills = [...new Set(d.vol_skills.filter(k => VOL_SKILLS.includes(k)))];
  if ('vol_hours' in d) out.vol_hours = VOL_HOURS.includes(d.vol_hours) ? d.vol_hours : '';
  if (Array.isArray(d.vol_resources)) out.vol_resources = [...new Set(d.vol_resources.filter(k => VOL_RESOURCES.includes(k)))];
  if (Array.isArray(d.times)) out.times = [...new Set(d.times.filter(t => TIME_SLOTS.includes(t)))];
  if (Array.isArray(d.study)) out.study = [...new Set(d.study.filter(t => STUDY_TIMES.includes(t)))];
  if ('net' in d) out.net = NET_ANSWERS.includes(d.net) ? d.net : '';
  if ('where' in d) out.where = WHERE_ANSWERS.includes(d.where) ? d.where : '';
  if ('pitch' in d) out.pitch = PITCH_ANSWERS.includes(d.pitch) ? d.pitch : '';
  if (Array.isArray(d.goals)) out.goals = [...new Set(d.goals.filter(k => GOAL_ANSWERS.includes(k)))];
  if ('study_hours' in d) out.study_hours = HOURS_WEEK.includes(d.study_hours) ? d.study_hours : '';
  if ('heard' in d) out.heard = HEARD_ANSWERS.includes(d.heard) ? d.heard : '';
  if (Array.isArray(d.slow)) out.slow = [...new Set(d.slow.filter(k => SLOW_ANSWERS.includes(k)))];
  EXPECT_KEYS.forEach(k => { if (!(k in d)) return; out[k] = k === 'q6' ? (['yes', 'no'].includes(d[k]) ? d[k] : '') : clean(d[k], 1500); });
  return out;
}

// The idea milestone: Cohort members lock in an idea by the end of week 2 (14 days after the cohort starts, or after they joined).
// Club members are in a class, not building a venture, so they have no idea milestone.
const IDEA_DAYS = 14;
function ideaInfo(mine, parts) {
  if (variantOf(mine.kind) === 'club') return { applies: false };
  const part = parts.find(x => x.key === 'product');
  const start = mine.starts_on ? new Date(mine.starts_on).getTime() : new Date(mine.decided_at || mine.created_at).getTime();
  const dueAt = new Date(start + IDEA_DAYS * 86400000).toISOString();
  return { applies: true, done: !!(part && part.done), missing: part ? part.missing : [], dueAt, overdue: !(part && part.done) && Date.now() > Date.parse(dueAt) };
}

// The program cohort someone belongs to now (finished the checklist or not).
async function memberCohort(pool, userId) {
  try {
    const r = await pool.query(
      `SELECT c.id, c.name, c.kind, c.starts_on, m.decided_at, m.created_at FROM memberships m JOIN cohorts c ON c.id = m.cohort_id
       WHERE m.user_id = $1 AND m.status IN ('admitted', 'graduated') AND c.kind IN ('program', 'club_track') ORDER BY (c.kind = 'program') DESC, m.created_at DESC LIMIT 1`, [userId]);
    return r.rows[0] || null;
  } catch (e) { return null; }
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
    if ((req.method === 'GET' && (q.admin || q.volunteers)) || (req.method === 'POST' && ['set-required', 'waive', 'set-group', 'suggest-groups', 'remind', 'import'].includes(body.action))) {
      const admin = requireRole(req, res, ['super_admin', 'chapter_admin']); if (!admin) return;
      if (!(await ready(pool))) return respondError(res, 503, NOT_READY);
      const cohortId = q.cohortId || body.cohortId;
      const co = (await pool.query('SELECT id, chapter_id, name, kind, starts_on, onboarding_required FROM cohorts WHERE id = $1', [cohortId])).rows[0];
      if (!co) return respondError(res, 404, 'Cohort not found');
      if (!canActOnChapter(admin, co.chapter_id)) return respondError(res, 403, 'You can only use your own chapter');
      if (req.method === 'POST' && body.action === 'set-required') {
        await pool.query('UPDATE cohorts SET onboarding_required = $2 WHERE id = $1', [co.id, body.on === true]);
        forgetGate();
        return respondSuccess(res, 200, { data: { on: body.on === true } });
      }
      // ---- put checklist answers back from a downloaded CSV: only fills people who have nothing saved yet ----
      if (req.method === 'POST' && body.action === 'import') {
        const rows = Array.isArray(body.rows) ? body.rows.slice(0, 500) : [];
        let restored = 0, skipped = 0, notFound = [];
        for (const r of rows) {
          const email = String(r.email || '').trim().toLowerCase();
          if (!email) continue;
          const u = (await pool.query('SELECT id FROM users WHERE lower(email) = $1 LIMIT 1', [email])).rows[0];
          if (!u) { notFound.push(email); continue; }
          const com = { ...cleanFollow(r.commitments || {}), ...cleanCommitments(r.commitments || {}) };
          const ins = await pool.query(
            `INSERT INTO cohort_onboarding (user_id, cohort_id, product, commitments, expectations, completed_at)
             VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (user_id, cohort_id) DO NOTHING`,
            [u.id, co.id, JSON.stringify(cleanProduct(r.product || {})), JSON.stringify(com), JSON.stringify(cleanExpect(r.expectations || {})), r.done === true ? new Date() : null]);
          if (ins.rowCount) restored++; else skipped++;
          const pr = r.profile || {};
          await pool.query(
            `UPDATE profiles SET phone = COALESCE(NULLIF(phone, ''), $2), school = COALESCE(NULLIF(school, ''), $3),
               department = COALESCE(NULLIF(department, ''), $4), year_level = COALESCE(NULLIF(year_level, ''), $5) WHERE user_id = $1`,
            [u.id, clean(pr.phone, 40) || null, clean(pr.school, 120) || null, clean(pr.department, 120) || null, clean(pr.level, 40) || null]);
        }
        forgetGate();
        return respondSuccess(res, 200, { data: { restored, skipped, notFound } });
      }
      // ---- volunteer groups: who can do what, and which group each person is in ----
      if ((req.method === 'GET' && q.volunteers) || (req.method === 'POST' && ['set-group', 'suggest-groups'].includes(body.action))) {
        const hasGroupCol = await hasColumns(pool, 'cohort_onboarding', ['volunteer_group']);
        const load = async () => (await pool.query(
          `SELECT u.id, u.first_name, u.last_name, u.email, o.expectations, pr.phone ${hasGroupCol ? ', o.volunteer_group' : ''}
           FROM memberships m JOIN users u ON u.id = m.user_id
           LEFT JOIN profiles pr ON pr.user_id = u.id
           LEFT JOIN cohort_onboarding o ON o.user_id = u.id AND o.cohort_id = m.cohort_id
           WHERE m.cohort_id = $1 AND m.status IN ('admitted', 'graduated') ORDER BY u.first_name, u.last_name`, [co.id])).rows;
        const shape = (r) => { const ex = r.expectations || {}; return { id: r.id, name: `${r.first_name} ${r.last_name}`.trim(), email: r.email, phone: r.phone || '',
          skills: Array.isArray(ex.vol_skills) ? ex.vol_skills.filter(k => VOL_SKILLS.includes(k)) : [], hours: VOL_HOURS.includes(ex.vol_hours) ? ex.vol_hours : '',
          resources: Array.isArray(ex.vol_resources) ? ex.vol_resources.filter(k => VOL_RESOURCES.includes(k)) : [], note: ex.q3 || '', group: hasGroupCol ? (r.volunteer_group || '') : '' }; };
        if (req.method === 'POST') {
          if (!hasGroupCol) return respondError(res, 503, 'Volunteer groups are not switched on yet. Run database/migrations/cohort_groups_v1.sql in Supabase.');
          if (body.action === 'set-group') {
            const m = (await pool.query(`SELECT 1 FROM memberships WHERE cohort_id = $1 AND user_id = $2 AND status IN ('admitted', 'graduated')`, [co.id, body.userId])).rows[0];
            if (!m) return respondError(res, 400, 'That person is not in this cohort.');
            const g = clean(body.group, 60);
            await pool.query(
              `INSERT INTO cohort_onboarding (user_id, cohort_id, volunteer_group) VALUES ($1, $2, $3)
               ON CONFLICT (user_id, cohort_id) DO UPDATE SET volunteer_group = EXCLUDED.volunteer_group, updated_at = NOW()`, [body.userId, co.id, g || null]);
            return respondSuccess(res, 200, { data: { ok: true } });
          }
          // suggest-groups: put everyone who has no group into the group their skills point to most.
          let assigned = 0;
          for (const r of (await load()).map(shape)) {
            if (r.group || !r.skills.length) continue;
            let best = null, bestN = 0;
            for (const [name, ks] of GROUPS) { const n = r.skills.filter(k => ks.includes(k)).length; if (n > bestN) { best = name; bestN = n; } }
            if (!best) continue;
            await pool.query(
              `INSERT INTO cohort_onboarding (user_id, cohort_id, volunteer_group) VALUES ($1, $2, $3)
               ON CONFLICT (user_id, cohort_id) DO UPDATE SET volunteer_group = EXCLUDED.volunteer_group, updated_at = NOW()`, [r.id, co.id, best]);
            assigned++;
          }
          return respondSuccess(res, 200, { data: { assigned } });
        }
        const people = (await load()).map(shape);
        const hoursTotal = people.reduce((n, p) => n + (HOURS_GUESS[p.hours] || 0), 0);
        return respondSuccess(res, 200, { data: { cohort: co.name, groupsReady: hasGroupCol, groups: GROUPS.map(g => g[0]), people, hoursTotal } });
      }
      // ---- reminder email to everyone who has not finished (at most one a day each; confirmed addresses only) ----
      if (req.method === 'POST' && body.action === 'remind') {
        if (!emailConfigured()) return respondError(res, 400, 'Email is not set up yet (see docs/EMAIL_SETUP.md), so nothing can be sent. You can copy their emails instead.');
        if (!(await hasColumns(pool, 'engagement_emails', ['user_id', 'kind', 'week_key']))) return respondError(res, 503, 'Run database/migrations/engage_v1.sql in Supabase first.');
        const withVerified = await hasColumns(pool, 'users', ['email_verified_at']);
        const rows = (await pool.query(
          `SELECT u.id, u.first_name, u.last_name, u.email, ${withVerified ? 'u.email_verified_at,' : ''} m.decided_at, m.created_at AS joined_at,
                  p.phone, p.school, p.department, p.year_level, p.profile_image_url, p.linkedin_url,
                  o.product, o.commitments, o.expectations, o.completed_at, o.waived_at
           FROM memberships m JOIN users u ON u.id = m.user_id
           LEFT JOIN profiles p ON p.user_id = u.id
           LEFT JOIN cohort_onboarding o ON o.user_id = u.id AND o.cohort_id = m.cohort_id
           WHERE m.cohort_id = $1 AND m.status IN ('admitted', 'graduated')`, [co.id])).rows;
        const day = new Date().toISOString().slice(0, 10);
        let sent = 0, skippedUnverified = 0, alreadyToday = 0, failed = 0, unfinished = 0;
        for (const r of rows) {
          if (r.completed_at || r.waived_at) continue;
          unfinished++;
          if (withVerified && !r.email_verified_at) { skippedUnverified++; continue; }
          const claim = await pool.query(`INSERT INTO engagement_emails (user_id, kind, week_key) VALUES ($1, 'checklist', $2) ON CONFLICT DO NOTHING RETURNING id`, [r.id, day]);
          if (!claim.rows[0]) { alreadyToday++; continue; }
          const open = evaluate({ u: r, p: r, o: r.product ? r : null }, variantOf(co.kind)).filter(x => !x.done && !x.optional);
          const due = new Date(new Date(r.decided_at || r.joined_at).getTime() + DUE_HOURS * 3600 * 1000);
          const late = Date.now() > due.getTime();
          const html = layout({
            heading: `Please finish your ${co.name} checklist`,
            bodyHtml: `<p>Hi ${esc(r.first_name || 'there')},</p><p>${late ? 'The 24 hours for your onboarding checklist have passed, and' : 'Your onboarding checklist is due, and'} we still need these from you:</p>
              <ul>${open.map(x => `<li><b>${esc(x.title)}</b>${x.missing.length ? ': ' + esc(x.missing.join(', ')) : ''}</li>`).join('')}</ul>
              <p>Your answers save as you go, so you can pick up where you stopped.</p>`,
            buttonText: 'Finish my checklist', buttonUrl: SITE_URL(),
            footer: `You are getting this because you are in the Venture Built ${co.kind === 'club_track' ? 'Club' : 'cohort'}. Questions? Reply to this email.`,
          });
          const text = `Hi ${r.first_name || 'there'},\n\nPlease finish your ${co.name} onboarding checklist. Still needed:\n${open.map(x => '- ' + x.title + (x.missing.length ? ': ' + x.missing.join(', ') : '')).join('\n')}\n\nFinish it here: ${SITE_URL()}`;
          const sentOk = await sendEmail({ to: r.email, subject: `Please finish your ${co.name} checklist`, html, text });
          if (sentOk.ok) sent++; else { failed++; await pool.query('DELETE FROM engagement_emails WHERE id = $1', [claim.rows[0].id]); }
        }
        return respondSuccess(res, 200, { data: { unfinished, sent, skippedUnverified, alreadyToday, failed } });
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
        const parts = evaluate({ u: r, p: r, o: r.product ? r : null }, variantOf(co.kind));
        const since = new Date(r.decided_at || r.joined_at).getTime();
        return { id: r.id, name: `${r.first_name} ${r.last_name}`.trim(), email: r.email, parts: parts.map(x => ({ key: x.key, done: x.done, optional: !!x.optional })), idea: ideaInfo({ ...co, decided_at: r.decided_at, created_at: r.joined_at }, parts),
          completed: !!r.completed_at, waived: !!r.waived_at, dueAt: new Date(since + DUE_HOURS * 3600 * 1000).toISOString(),
          profile: { phone: r.phone, school: r.school, department: r.department, level: r.year_level, photo: r.profile_image_url, linkedin: r.linkedin_url, other: r.website_url },
          product: r.product || {}, commitments: r.commitments || {}, expectations: r.expectations || {} };
      });
      return respondSuccess(res, 200, { data: { cohort: co.name, variant: variantOf(co.kind), required: !!co.onboarding_required, people: data } });
    }

    // ------------------------------ member ------------------------------
    const user = requireAuth(req, res); if (!user) return;
    if (!(await ready(pool))) {
      if (req.method === 'GET') return respondSuccess(res, 200, { data: { required: false } });   // nothing is switched on: nothing is locked
      return respondError(res, 503, NOT_READY);
    }
    const gate = await gatingCohort(pool, user.id);
    const mine = gate || await memberCohort(pool, user.id);   // the cohort whose details this person can read and edit

    // ?card=1: the "Your venture" card on a cohort member's dashboard.
    if (req.method === 'GET' && q.card) {
      if (!mine) return respondSuccess(res, 200, { data: { card: false } });
      let path = null;
      if (variantOf(mine.kind) === 'club') {
        const hasStage = await hasColumns(pool, 'assignments', ['path_stage']);
        const rows = !hasStage ? [] : (await pool.query(
          `SELECT a.path_stage AS stage, COUNT(*)::int AS total,
                  COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM submissions s WHERE s.assignment_id = a.id AND s.submitted_by = $2 AND s.status = 'approved'))::int AS done
             FROM assignments a JOIN weeks w ON w.id = a.week_id WHERE w.cohort_id = $1 AND a.path_stage IS NOT NULL GROUP BY a.path_stage`, [mine.id, user.id])).rows;
        const by = Object.fromEntries(rows.map(r => [r.stage, r]));
        const mats = await require('./clubPath').materialsByStage(pool, user.id);
        // A stage counts its graded lessons when it has some; until then it counts the videos and readings marked as done.
        path = require('./lessons').PATH_STAGES.map(([key, label]) => { const l = by[key] || {}; return l.total ? { key, label, total: l.total, done: l.done || 0, kind: 'lessons' } : { key, label, total: mats[key].total, done: mats[key].done, kind: 'materials' }; });
      }
      const { u, p, o } = await loadFor(pool, user.id, mine.id);
      const pr = (o && o.product) || {}, ex = (o && o.expectations) || {};
      return respondSuccess(res, 200, { data: { card: true, variant: variantOf(mine.kind), cohort: mine.name, cohortId: mine.id, name: `${u.first_name} ${u.last_name}`.trim(), photo: p.profile_image_url || '',
        product: { name: pr.product_name || '', oneLiner: pr.one_liner || '', problem: pr.problem || '', stage: pr.stage || '', team: pr.team || '', market: pr.target_market || '' },
        times: Array.isArray(ex.times) ? ex.times.filter(t => TIME_SLOTS.includes(t)) : [], hasDetails: variantOf(mine.kind) === 'club' ? true : !!pr.product_name, volunteerGroup: (o && o.volunteer_group) || '',
        idea: ideaInfo(mine, evaluate({ u, p, o }, variantOf(mine.kind))), path } });
    }

    if (req.method === 'GET') {
      // ?edit=1: someone who already finished (or was let in) can open their answers and update them.
      if (!gate && !(q.edit && mine)) {
        // Open Club: nobody is held at the checklist. A Club member who has not finished the essentials gets a gentle "finish your setup" card.
        if (mine && variantOf(mine.kind) === 'club') {
          const { u, p, o } = await loadFor(pool, user.id, mine.id);
          if (!(o && (o.completed_at || o.waived_at))) {
            const parts = evaluate({ u, p, o }, 'club');
            const core = parts.filter(x => !x.optional);
            if (!core.every(x => x.done)) return respondSuccess(res, 200, { data: { required: false, setup: { done: core.filter(x => x.done).length, total: core.length, parts: core.map(x => ({ key: x.key, title: x.title, done: x.done, missing: x.missing })) } } });
          }
        }
        return respondSuccess(res, 200, { data: { required: false } });
      }
      const { u, p, o } = await loadFor(pool, user.id, mine.id);
      const variant = variantOf(mine.kind), parts = evaluate({ u, p, o }, variant);
      const since = new Date(mine.decided_at || mine.created_at).getTime();
      return respondSuccess(res, 200, { data: {
        required: !!gate, edit: !gate, variant, cohort: { id: mine.id, name: mine.name }, dueAt: new Date(since + DUE_HOURS * 3600 * 1000).toISOString(),
        parts, complete: parts.filter(x => !x.optional).every(x => x.done), idea: ideaInfo(mine, parts),
        profile: { firstName: u.first_name, lastName: u.last_name, phone: p.phone || '', school: p.school || '', department: p.department || '', level: p.year_level || '',
          photo: p.profile_image_url || '', linkedin: p.linkedin_url || '', other: p.website_url || '' },
        product: (o && o.product) || {}, commitments: (o && o.commitments) || {}, expectations: (o && o.expectations) || {},
      } });
    }
    if (req.method !== 'POST') return respondError(res, 404, 'Not found');
    if (!mine) return respondError(res, 409, 'There is no checklist to fill in.');

    if (body.action === 'save') {
      const map = { follow: ['commitments', cleanFollow], product: ['product', cleanProduct], commitments: ['commitments', cleanCommitments], expectations: ['expectations', cleanExpect] };
      const spec = map[body.part]; if (!spec) return respondError(res, 400, 'Unknown part.');
      const [col, fn] = spec;
      const data = fn(body.data && typeof body.data === 'object' ? body.data : {});
      await pool.query(
        `INSERT INTO cohort_onboarding (user_id, cohort_id, ${col}) VALUES ($1, $2, $3::jsonb)
         ON CONFLICT (user_id, cohort_id) DO UPDATE SET ${col} = cohort_onboarding.${col} || EXCLUDED.${col}, updated_at = NOW()`, [user.id, mine.id, JSON.stringify(data)]);
      const { u, p, o } = await loadFor(pool, user.id, mine.id);
      const parts = evaluate({ u, p, o }, variantOf(mine.kind));
      // Open Club: once the essentials are in, mark the setup finished so the dashboard card goes away.
      if (!gate && variantOf(mine.kind) === 'club' && parts.filter(x => !x.optional).every(x => x.done)) {
        await pool.query(`UPDATE cohort_onboarding SET completed_at = COALESCE(completed_at, NOW()) WHERE user_id = $1 AND cohort_id = $2`, [user.id, mine.id]);
      }
      return respondSuccess(res, 200, { data: { parts } });
    }
    if (body.action === 'submit') {
      if (!gate) return respondError(res, 409, 'There is nothing to submit.');
      const { u, p, o } = await loadFor(pool, user.id, gate.id);
      const parts = evaluate({ u, p, o }, variantOf(gate.kind));
      const open = parts.filter(x => !x.done && !x.optional);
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

// The idea gate: a Cohort member who has not locked in an idea cannot open Week 3 or later. Only applies while the cohort's
// checklist is switched on (so nothing changes for a cohort that is not using it), never to admins, and an admin can let
// someone through from the Onboarding checklist ("Let in"). Returns null (fine) or { message }.
const IDEA_GATE_WEEK = 3;
async function ideaGate(pool, userId, cohortId, weekNumber) {
  try {
    if (!(await ready(pool)) || !(Number(weekNumber) >= IDEA_GATE_WEEK)) return null;
    const row = (await pool.query(
      `SELECT c.kind, c.onboarding_required, u.role,
              (SELECT m.status FROM memberships m WHERE m.cohort_id = c.id AND m.user_id = u.id) AS membership
         FROM cohorts c, users u WHERE c.id = $1 AND u.id = $2`, [cohortId, userId])).rows[0];
    if (!row || row.kind !== 'program' || !row.onboarding_required || row.role !== 'cohort_member') return null;
    if (!['admitted', 'graduated'].includes(row.membership)) return null;
    const { u, p, o } = await loadFor(pool, userId, cohortId);
    const waived = (await pool.query('SELECT 1 FROM cohort_onboarding WHERE user_id = $1 AND cohort_id = $2 AND waived_at IS NOT NULL', [userId, cohortId])).rows[0];
    if (waived) return null;
    const idea = evaluate({ u, p, o }, 'cohort').find(x => x.key === 'product');
    if (idea && idea.done) return null;
    return { message: `Lock in your idea to open Week ${weekNumber}. It takes a few minutes: open your dashboard and tap "Add my idea". It does not have to be perfect, and you can change it later.` };
  } catch (e) { return null; }
}

module.exports = { handle, evaluate, judge, variantOf, ideaInfo, ideaGate, IDEA_GATE_WEEK };
