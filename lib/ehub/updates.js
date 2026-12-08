// Updates: the engine behind "new thing happened -> a catchy post in Announcements -> an email to the right members".
// Used by announcements (admin-written), and by sessions, assignments, jobs, opportunities and tools (automatic).
// Needs database/migrations/announce_v2.sql and announce_v3.sql. Until they run, nothing here does anything and nothing breaks.

const { randomUUID: uuidv4 } = require('crypto');
const { hasColumns } = require('./schemaCheck');
const { sendEmailBatch, emailConfigured, catchyLayout, esc, SITE_URL } = require('../email');

const MEMBER_ROLES = ['member', 'community_member', 'club_member', 'cohort_member'];
const COHORT_TIER = ['club_member', 'cohort_member'];
const BATCH = 100;                                           // Resend takes up to 100 emails in one request
const dailyCap = () => Math.max(10, Number(process.env.EMAIL_DAILY_CAP) || 90);   // the free Resend plan allows 100 a day

const KINDS = {
  announcement: { emoji: '📣', tag: 'ANNOUNCEMENT', cta: 'Open the hub', path: '/announcements', label: 'Announcement' },
  session: { emoji: '📅', tag: 'NEW SESSION', cta: 'Save my seat', path: '/events', label: 'New session' },
  assignment: { emoji: '📝', tag: 'NEW ASSIGNMENT', cta: 'Start now', path: '/curriculum', label: 'New assignment' },
  job: { emoji: '💼', tag: 'NEW ROLE', cta: 'See the role', path: '/opportunities', label: 'New role' },
  opportunity: { emoji: '✨', tag: 'NEW OPPORTUNITY', cta: 'Take a look', path: '/opportunities', label: 'New opportunity' },
  tool: { emoji: '🛠️', tag: 'NEW TOOL', cta: 'Check it out', path: '/tools', label: 'New tool' },
  cofounder: { emoji: '🤝', tag: 'CO-FOUNDER WANTED', cta: 'See the post', path: '/cofounders', label: 'Co-founder post' },
};
const AUTO_TYPES = ['session', 'assignment', 'job', 'opportunity', 'tool', 'cofounder'];
const DEFAULT_CONFIG = { session: true, assignment: true, job: true, opportunity: true, tool: true, cofounder: true };

async function v2Ready(pool) {
  return (await hasColumns(pool, 'announcements', ['question', 'options', 'email_requested']))
    && (await hasColumns(pool, 'announcement_answers', ['announcement_id', 'user_id', 'choice']))
    && (await hasColumns(pool, 'announcement_emails', ['announcement_id', 'user_id']));
}
async function v3Ready(pool) {
  return (await v2Ready(pool)) && (await hasColumns(pool, 'announcements', ['kind', 'link', 'cohort_id', 'ref']));
}

// ---- Settings: which automatic updates are switched on (stored in hub_settings, default all on) ----
async function getConfig(pool) {
  try {
    const r = await pool.query(`SELECT value FROM hub_settings WHERE key = 'update_emails'`);
    const v = r.rows[0] && r.rows[0].value;
    return { ...DEFAULT_CONFIG, ...(v && typeof v === 'object' ? v : {}) };
  } catch (e) { return { ...DEFAULT_CONFIG }; }
}
async function setConfig(pool, cfg, userId) {
  const clean = {}; AUTO_TYPES.forEach(t => { clean[t] = cfg[t] !== false; });
  await pool.query(
    `INSERT INTO hub_settings (key, value, updated_by) VALUES ('update_emails', $1::jsonb, $2)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = CURRENT_TIMESTAMP`, [JSON.stringify(clean), userId]);
  return clean;
}

// ---- Who gets it: the right audience, a confirmed email, not suspended, announcement emails not switched off ----
async function recipientFilter(pool, a) {
  const roles = a.audience === 'cohort' ? (a.cohort_id ? COHORT_TIER : ['cohort_member']) : MEMBER_ROLES;
  const [canSuspend, prefs] = await Promise.all([
    hasColumns(pool, 'users', ['suspended_at']), hasColumns(pool, 'notification_prefs', ['user_id', 'prefs'])]);
  const params = [a.chapter_id, roles];
  const where = ['u.chapter_id = $1', 'u.role = ANY($2::text[])', "u.email IS NOT NULL", "u.email <> ''"];
  if (canSuspend) where.push('u.suspended_at IS NULL');
  // Unconfirmed emails are included on purpose: everyone with an address on file hears about it (the admin asked for this).
  if (prefs) where.push("NOT EXISTS (SELECT 1 FROM notification_prefs np WHERE np.user_id = u.id AND np.prefs->>'announcements' = 'false')");
  // Only people who were already members when it was posted: someone who joins later is not sent old news.
  if (a.created_at) { params.push(a.created_at); where.push(`u.created_at <= ($${params.length}::timestamp + INTERVAL '5 minutes')`); }
  if (a.cohort_id) {
    params.push(a.cohort_id);
    where.push(`EXISTS (SELECT 1 FROM memberships m WHERE m.cohort_id = $${params.length}::uuid AND m.user_id = u.id AND m.status IN ('admitted','graduated'))`);
  }
  return { where: where.join(' AND '), params };
}

async function emailProgress(pool, a) {
  const { where, params } = await recipientFilter(pool, a);
  const total = Number((await pool.query(`SELECT COUNT(*)::int AS n FROM users u WHERE ${where}`, params)).rows[0].n);
  const left = Number((await pool.query(
    `SELECT COUNT(*)::int AS n FROM users u WHERE ${where} AND NOT EXISTS (SELECT 1 FROM announcement_emails ae WHERE ae.announcement_id = $${params.length + 1} AND ae.user_id = u.id)`, [...params, a.id])).rows[0].n);
  return { total, sent: total - left, remaining: left };
}

// How many more emails can go out today without passing the free-plan limit.
async function dailyRoom(pool) {
  try {
    const n = Number((await pool.query(`SELECT COUNT(*)::int AS n FROM announcement_emails WHERE sent_at > NOW() - INTERVAL '1 day'`)).rows[0].n);
    return Math.max(0, dailyCap() - n);
  } catch (e) { return 0; }
}

// ---- The email itself: catchy, with one big button to the right page ----
function mailFor(a, user) {
  const k = KINDS[a.kind] || KINDS.announcement;
  const hasQ = a.question && Array.isArray(a.options) && a.options.length;
  const safePath = a.link && /^\/[A-Za-z0-9/_?=&.-]*$/.test(a.link) ? a.link : k.path;
  const url = SITE_URL() + safePath;
  const hey = user.first_name ? `Hey ${user.first_name} 👋` : 'Hey 👋';
  const pills = hasQ ? `<p style="margin:20px 0 6px;font-weight:800;font-size:16px;">${esc(a.question)}</p><p style="margin:0;">${a.options.map(o => `<span style="display:inline-block;border:2px solid #3ebd79;color:#0f5a36;font-weight:800;border-radius:999px;padding:7px 15px;margin:0 8px 8px 0;font-size:15px;">${esc(o)}</span>`).join('')}</p>` : '';
  const html = catchyLayout({
    preheader: String(a.body || '').replace(/\s+/g, ' ').slice(0, 110), tag: k.tag, tagEmoji: k.emoji, greeting: hey, headline: a.title,
    bodyHtml: `<p style="white-space:pre-wrap;margin:0;">${esc(a.body)}</p>`, extraHtml: pills,
    buttonText: hasQ ? 'Answer in one tap' : k.cta, buttonUrl: url, moreUrl: SITE_URL() + '/announcements',
    footer: 'You get these because you are a member of Venture Built. Too many? Turn off "Announcements" in Notifications inside the hub and we will stop the emails.',
  });
  const text = `${hey}\n\n${k.emoji} ${a.title}\n\n${a.body}\n${hasQ ? `\n${a.question}\nOptions: ${a.options.join(', ')}\n` : ''}\n${k.cta}: ${url}\n\nEverything new: ${SITE_URL()}/announcements\nTo stop these emails, turn off "Announcements" in Notifications inside the hub.`;
  return { subject: `${k.emoji} ${a.title}`.slice(0, 150), html, text };
}

// Emails the next people who have not had this one yet, as ONE request, up to today's limit. Safe to call again.
async function sendBatch(pool, a, { limit = BATCH } = {}) {
  if (!emailConfigured()) return { ok: false, reason: 'Email is not set up yet (see docs/EMAIL_SETUP.md), so it was only posted in the hub.' };
  const room = await dailyRoom(pool);
  if (room <= 0) return { ok: true, sent: 0, failed: 0, capped: true, ...(await emailProgress(pool, a)) };
  const n = Math.max(1, Math.min(BATCH, limit, room));
  const { where, params } = await recipientFilter(pool, a);
  const rows = (await pool.query(
    `SELECT u.id, u.email, u.first_name FROM users u WHERE ${where}
        AND NOT EXISTS (SELECT 1 FROM announcement_emails ae WHERE ae.announcement_id = $${params.length + 1} AND ae.user_id = u.id)
      ORDER BY u.created_at LIMIT ${n}`, [...params, a.id])).rows;
  if (!rows.length) return { ok: true, sent: 0, failed: 0, ...(await emailProgress(pool, a)) };
  // Claim first so two runs at once cannot double-send; give the claims back if the email service says no.
  const claimed = (await pool.query(
    `INSERT INTO announcement_emails (announcement_id, user_id) SELECT $1, x FROM unnest($2::uuid[]) AS x ON CONFLICT DO NOTHING RETURNING user_id`, [a.id, rows.map(r => r.id)])).rows.map(r => r.user_id);
  const mine = rows.filter(r => claimed.includes(r.id));
  const r = await sendEmailBatch(mine.map(u => ({ to: u.email, ...mailFor(a, u) })));
  if (!r.ok) {
    if (claimed.length) await pool.query('DELETE FROM announcement_emails WHERE announcement_id = $1 AND user_id = ANY($2::uuid[])', [a.id, claimed]);
    return { ok: false, reason: r.reason === 'provider_error' ? `The email service refused the send (status ${r.status || '?'}). It will be tried again.` : 'Could not reach the email service. It will be tried again.' };
  }
  return { ok: true, sent: mine.length, failed: 0, ...(await emailProgress(pool, a)) };
}

// ---- The words for each kind of automatic update ----
const when = (d) => { try { return new Date(d).toLocaleString('en-NG', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Lagos' }); } catch (e) { return ''; } };
const clip = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };
const COPY = {
  session: (d) => ({ title: `New session: ${d.title}`, link: '/events',
    body: `${[when(d.startsAt), d.location].filter(Boolean).join(' · ')}\nSeats go fast, so tap in and RSVP now. We would love to see you there.` }),
  assignment: (d) => ({ title: `New assignment: ${d.title}`, link: '/curriculum',
    body: `${d.brief ? clip(d.brief, 200) + '\n' : ''}Your next assignment just dropped. Start early, ask in Community if you get stuck, and keep your momentum going.` }),
  job: (d) => ({ title: `New ${({ paid_job: 'paid job', internship: 'internship', volunteer: 'volunteer role', freelance: 'freelance gig' })[d.kind] || 'role'}: ${d.title}`, link: `/opportunities/${d.id}`,
    body: `${d.company ? d.company + ' is hiring. ' : ''}${[d.payType === 'unpaid' ? 'Unpaid' : (d.payDetail || (d.payType === 'stipend' ? 'Stipend' : 'Paid')), d.workMode, d.hours].filter(Boolean).join(' · ')}\n${d.deadline ? 'Apply by ' + String(d.deadline).slice(0, 10) + '. ' : ''}Real experience for student builders: have a look before it fills.` }),
  opportunity: (d) => ({ title: `New opportunity: ${d.title}`, link: `/opportunities/${d.id}`,
    body: `${d.organisation ? d.organisation + '. ' : ''}${clip(d.description, 170)}\nOpportunities move fast, so have a look today.` }),
  tool: (d) => ({ title: `New on the shelf: ${d.name}`, link: '/tools',
    body: `${d.summary}${d.studentDeal ? '\nStudents get a deal on this one.' : ''}\nOne more tool to help you build faster.` }),
};

const ROLE_WORDS = { technical: 'a technical co-founder', sales: 'a sales co-founder', design: 'a design co-founder', product: 'a product co-founder', operations: 'an operations co-founder', marketing: 'a marketing co-founder', finance: 'a finance co-founder', other: 'a co-founder' };
COPY.cofounder = (d) => ({ title: `Co-founder wanted: ${clip(d.headline, 90)}`, link: '/cofounders',
  body: `${d.name ? d.name + ' is looking for ' : 'Looking for '}${(d.lookingFor || []).map(r => ROLE_WORDS[r] || 'a co-founder').join(' and ')}.\nCould that be you? Have a look, and raise your hand in one tap.` });

// ---- Post one update (never throws, so the thing that caused it is never held up) ----
// u = { type, refId, chapterId, cohortId?, audience?, authorId, data }
async function postUpdate(pool, u) {
  try {
    if (!AUTO_TYPES.includes(u.type) || !u.chapterId || !u.authorId || !(await v3Ready(pool))) return null;
    const cfg = await getConfig(pool);
    if (cfg[u.type] === false) return null;
    const copy = COPY[u.type](u.data || {});
    // Many created at once (for example a whole cloned curriculum) are not announced one by one: the weekly email covers them.
    const burst = Number((await pool.query(
      `SELECT COUNT(*)::int AS n FROM announcements WHERE chapter_id = $1 AND kind = $2 AND COALESCE(cohort_id::text, '') = COALESCE($3::text, '') AND created_at > NOW() - INTERVAL '1 hour'`,
      [u.chapterId, u.type, u.cohortId || null])).rows[0].n);
    if (burst >= 3) return null;
    const id = uuidv4();
    const audience = u.audience || (u.cohortId ? 'cohort' : 'all');
    const ins = await pool.query(
      `INSERT INTO announcements (id, chapter_id, author_id, title, body, audience, kind, link, cohort_id, ref, email_requested)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,TRUE) ON CONFLICT (ref) WHERE ref IS NOT NULL DO NOTHING RETURNING id`,
      [id, u.chapterId, u.authorId, copy.title.slice(0, 255), copy.body, audience, u.type, copy.link, u.cohortId || null, `${u.type}:${u.refId}`.slice(0, 80)]);
    if (!ins.rows[0]) return null;
    await sendBatch(pool, { id, chapter_id: u.chapterId, audience, cohort_id: u.cohortId || null, title: copy.title, body: copy.body, kind: u.type, link: copy.link, question: null, options: null });
    try { await require('../push').notifyAudience(pool, { chapterId: u.chapterId, audience, cohortId: u.cohortId || null, exclude: u.authorId }, { title: copy.title, body: String(copy.body).split('\n')[0], url: copy.link || '/announcements', tag: `upd-${id}`, category: u.type === 'opportunity' || u.type === 'job' ? 'opportunities' : 'announcements' }); } catch (e) { /* alerts never block this */ }
    return id;
  } catch (e) { console.error('[update]', e && e.message); return null; }
}

// ---- Daily cron: send the rest of anything that did not fit under today's limit ----
async function flushAnnouncementEmails(pool) {
  if (!emailConfigured()) return { ok: false, reason: 'not_configured' };
  if (!(await v2Ready(pool))) return { ok: false, reason: 'not_ready' };
  const v3 = await v3Ready(pool);
  const rows = (await pool.query(
    `SELECT id, chapter_id, title, body, audience, created_at, question, options ${v3 ? ', kind, link, cohort_id' : ''}
       FROM announcements WHERE email_requested = TRUE AND created_at > NOW() - INTERVAL '14 days' ORDER BY created_at ASC LIMIT 50`)).rows;
  let sent = 0;
  for (const a of rows) {
    if ((await dailyRoom(pool)) <= 0) break;
    const r = await sendBatch(pool, a);
    if (r.ok) sent += r.sent || 0; else if (r.reason && /refused/.test(r.reason)) break;
  }
  return { ok: true, sent };
}

module.exports = { KINDS, AUTO_TYPES, DEFAULT_CONFIG, v2Ready, v3Ready, getConfig, setConfig, recipientFilter, emailProgress, dailyRoom, dailyCap, mailFor, sendBatch, postUpdate, flushAnnouncementEmails };
