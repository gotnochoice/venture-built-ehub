const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireRole, canActOnChapter } = require('./access');
const { hasColumns } = require('./schemaCheck');
const { sendEmail, emailConfigured, layout, esc, SITE_URL } = require('../email');
const { getHighlights, highlightsHtml, highlightsText } = require('./hubHighlights');
const { weekKey, promptFor } = require('./weekly');

// Admin: bring members back. Needs database/migrations/engage_v1.sql.
//   GET  /api/v1/engagement?chapterId=...&summary=1     numbers: members, active, answered, digest sent/eligible
//   GET  /api/v1/engagement?chapterId=...&inactive=7    members not seen for N days (default 7)
//   POST {action:'send-digest', chapterId, limit}       send this week's digest to up to `limit` members who have not had it
//   POST {action:'nudge', chapterId, userIds:[...]}     a friendly "we miss you" email, once a week per person
// The weekly digest also goes out on its own (api/cron/digest.js).

const NOT_READY = 'Engagement tools are not switched on yet. Run database/migrations/engage_v1.sql in Supabase.';
const MEMBER_ROLES = ['member', 'community_member', 'club_member', 'cohort_member'];
const MAX_DIGEST_BATCH = 80;      // Resend's free plan allows 100 emails a day; leave room for sign-in emails
const MAX_NUDGE_BATCH = 25;
const isMissingTable = (e) => e && e.code === '42P01';

async function ready(pool) {
  return hasColumns(pool, 'engagement_emails', ['user_id', 'kind', 'week_key']) && hasColumns(pool, 'weekly_checkins', ['user_id', 'week_key']);
}

// Members who may get the digest: real member roles, a confirmed email address, not suspended, have not switched
// it off, not sent yet this week. (Unconfirmed addresses are skipped so typos never bounce.)
function eligibleSql(canSuspend, scoped, verified) {
  return `FROM users u
    WHERE u.role = ANY($1::text[]) ${scoped ? 'AND u.chapter_id = $3' : ''} AND u.email IS NOT NULL
      ${canSuspend ? 'AND u.suspended_at IS NULL' : ''}
      ${verified ? 'AND u.email_verified_at IS NOT NULL' : ''}
      AND NOT EXISTS (SELECT 1 FROM notification_prefs np WHERE np.user_id = u.id AND np.prefs->>'digest' = 'false')
      AND NOT EXISTS (SELECT 1 FROM engagement_emails e WHERE e.user_id = u.id AND e.kind = 'digest' AND e.week_key = $2)`;
}
async function eligibleCount(pool, key, chapterId) {
  const canSuspend = await hasColumns(pool, 'users', ['suspended_at']);
  const hasPrefs = await hasColumns(pool, 'notification_prefs', ['user_id', 'prefs']);
  const verified = await hasColumns(pool, 'users', ['email_verified_at']);
  let sql = eligibleSql(canSuspend, !!chapterId, verified);
  if (!hasPrefs) sql = sql.replace(/AND NOT EXISTS \(SELECT 1 FROM notification_prefs[^\n]*\n/, '');
  const params = chapterId ? [MEMBER_ROLES, key, chapterId] : [MEMBER_ROLES, key];
  return (await pool.query(`SELECT COUNT(*)::int AS n ${sql}`, params)).rows[0].n;
}

async function digestFor(pool, u, key) {
  const [highlights, answered] = await Promise.all([
    getHighlights(pool, u.chapter_id),
    pool.query('SELECT COUNT(*)::int AS n FROM weekly_checkins WHERE week_key = $1', [key]).then(r => r.rows[0].n).catch(() => 0),
  ]);
  const prompt = promptFor(key);
  const hi = (u.first_name || 'there');
  const html = layout({
    heading: `Your week at Venture Built`,
    bodyHtml: `<p>Hi ${esc(hi)},</p>
      <p><b>This week's question:</b> ${esc(prompt)}</p>
      <p>${answered ? `${answered} ${answered === 1 ? 'member has' : 'members have'} answered so far. ` : ''}It takes one line, and others can cheer you on.</p>
      ${highlightsHtml(highlights)}`,
    buttonText: 'Answer this week', buttonUrl: SITE_URL(),
    footer: `You get this once a week. To stop it, turn off "Weekly email" in Notifications inside the hub.`,
  });
  const text = `Hi ${hi},\n\nThis week's question: ${prompt}\n${answered ? `${answered} members have answered so far.\n` : ''}Answer in one line: ${SITE_URL()}\n${highlightsText(highlights)}\n\nTo stop these emails, turn off "Weekly email" in Notifications inside the hub.`;
  return { subject: 'Your week at Venture Built', html, text };
}

// Sends the digest to up to `limit` members who have not had it this week. Safe to call again: nobody gets two.
async function sendDigestBatch(pool, { limit = MAX_DIGEST_BATCH, chapterId = null } = {}) {
  if (!emailConfigured()) return { ok: false, reason: 'Email is not set up yet (see docs/EMAIL_SETUP.md).' };
  if (!(await ready(pool))) return { ok: false, reason: NOT_READY };
  const key = weekKey();
  const n = Math.max(1, Math.min(MAX_DIGEST_BATCH, Number(limit) || MAX_DIGEST_BATCH));
  const canSuspend = await hasColumns(pool, 'users', ['suspended_at']);
  const hasPrefs = await hasColumns(pool, 'notification_prefs', ['user_id', 'prefs']);
  const verified = await hasColumns(pool, 'users', ['email_verified_at']);
  let sql = eligibleSql(canSuspend, !!chapterId, verified);
  if (!hasPrefs) sql = sql.replace(/AND NOT EXISTS \(SELECT 1 FROM notification_prefs[^\n]*\n/, '');
  const params = chapterId ? [MEMBER_ROLES, key, chapterId] : [MEMBER_ROLES, key];
  const rows = (await pool.query(
    `SELECT u.id, u.email, u.first_name, u.chapter_id ${sql} ORDER BY u.last_seen_at DESC NULLS LAST LIMIT ${n}`, params)).rows;
  let sent = 0, failed = 0;
  for (const u of rows) {
    // Claim first so two runs at once cannot double-send; give the claim back if the email fails.
    const claim = await pool.query(`INSERT INTO engagement_emails (user_id, kind, week_key) VALUES ($1, 'digest', $2) ON CONFLICT DO NOTHING RETURNING id`, [u.id, key]);
    if (!claim.rows[0]) continue;
    const mail = await digestFor(pool, u, key);
    const r = await sendEmail({ to: u.email, ...mail });
    if (r.ok) sent++; else { failed++; await pool.query('DELETE FROM engagement_emails WHERE id = $1', [claim.rows[0].id]); if (r.reason === 'provider_error' && r.status === 429) break; }
  }
  const remaining = await eligibleCount(pool, key, chapterId);
  return { ok: true, sent, failed, remaining, weekKey: key };
}

async function sendNudges(pool, admin, chapterId, userIds) {
  if (!emailConfigured()) return { ok: false, reason: 'Email is not set up yet (see docs/EMAIL_SETUP.md).' };
  if (!(await ready(pool))) return { ok: false, reason: NOT_READY };
  const key = weekKey();
  const ids = [...new Set((userIds || []).filter(x => typeof x === 'string'))].slice(0, MAX_NUDGE_BATCH);
  if (!ids.length) return { ok: false, reason: 'Pick at least one member.' };
  const rows = (await pool.query(
    `SELECT id, email, first_name, chapter_id FROM users WHERE id = ANY($1::uuid[]) AND chapter_id = $2 AND role = ANY($3::text[])
       ${(await hasColumns(pool, 'users', ['email_verified_at'])) ? 'AND email_verified_at IS NOT NULL' : ''}`, [ids, chapterId, MEMBER_ROLES])).rows;
  let sent = 0, skipped = ids.length - rows.length, failed = 0;   // skipped includes anyone without a confirmed email
  for (const u of rows) {
    const claim = await pool.query(`INSERT INTO engagement_emails (user_id, kind, week_key) VALUES ($1, 'nudge', $2) ON CONFLICT DO NOTHING RETURNING id`, [u.id, key]);
    if (!claim.rows[0]) { skipped++; continue; }
    const highlights = await getHighlights(pool, u.chapter_id);
    const html = layout({
      heading: `${u.first_name || 'Hi'}, we saved you a seat`,
      bodyHtml: `<p>It has been a little while since you were on the hub. Here is what is happening, and one small thing to try: answer this week's question in one line.</p>
        <p><b>${esc(promptFor(key))}</b></p>${highlightsHtml(highlights)}`,
      buttonText: 'Come back', buttonUrl: SITE_URL(),
      footer: `You are getting this because you joined Venture Built. If you would rather not hear from us, reply and tell us.`,
    });
    const text = `Hi ${u.first_name || 'there'},\n\nIt has been a little while since you were on the hub. This week's question: ${promptFor(key)}\n${SITE_URL()}\n${highlightsText(highlights)}`;
    const r = await sendEmail({ to: u.email, subject: 'We saved you a seat at Venture Built', html, text });
    if (r.ok) sent++; else { failed++; await pool.query('DELETE FROM engagement_emails WHERE id = $1', [claim.rows[0].id]); }
  }
  return { ok: true, sent, skipped, failed };
}

async function handle(req, res) {
  const admin = requireRole(req, res, ['super_admin', 'chapter_admin']); if (!admin) return;
  const pool = getPool();
  const q = req.query || {};
  const body = req.body || {};
  const chapterId = q.chapterId || body.chapterId;
  if (!chapterId) return respondError(res, 400, 'chapterId is required');
  if (!canActOnChapter(admin, chapterId)) return respondError(res, 403, 'You can only use this for your own chapter');
  try {
    if (!(await ready(pool))) return respondError(res, 503, NOT_READY);
    const key = weekKey();
    if (req.method === 'GET' && q.summary) {
      const one = async (sql, params) => (await pool.query(sql, params)).rows[0].n;
      const members = await one(`SELECT COUNT(*)::int AS n FROM users WHERE chapter_id = $1 AND role = ANY($2::text[])`, [chapterId, MEMBER_ROLES]);
      const active7 = await one(`SELECT COUNT(*)::int AS n FROM users WHERE chapter_id = $1 AND role = ANY($2::text[]) AND last_seen_at > NOW() - INTERVAL '7 days'`, [chapterId, MEMBER_ROLES]);
      const answered = await one(`SELECT COUNT(*)::int AS n FROM weekly_checkins w JOIN users u ON u.id = w.user_id WHERE u.chapter_id = $1 AND w.week_key = $2`, [chapterId, key]);
      const digestSent = await one(`SELECT COUNT(*)::int AS n FROM engagement_emails e JOIN users u ON u.id = e.user_id WHERE u.chapter_id = $1 AND e.kind = 'digest' AND e.week_key = $2`, [chapterId, key]);
      const unconfirmed = (await hasColumns(pool, 'users', ['email_verified_at'])) ? await one(`SELECT COUNT(*)::int AS n FROM users WHERE chapter_id = $1 AND role = ANY($2::text[]) AND email_verified_at IS NULL`, [chapterId, MEMBER_ROLES]) : 0;
      return respondSuccess(res, 200, { data: { weekKey: key, unconfirmed, members, active7, answered, digestSent, digestWaiting: await eligibleCount(pool, key, chapterId), emailReady: emailConfigured() } });
    }
    if (req.method === 'GET' && q.inactive) {
      const days = Math.max(1, Math.min(90, Number(q.inactive) || 7));
      const canSuspend = await hasColumns(pool, 'users', ['suspended_at']);
      const r = await pool.query(
        `SELECT u.id, u.first_name, u.last_name, u.email, u.role, u.created_at, u.last_seen_at,
                EXISTS (SELECT 1 FROM engagement_emails e WHERE e.user_id = u.id AND e.kind = 'nudge' AND e.week_key = $4) AS nudged
         FROM users u
         WHERE u.chapter_id = $1 AND u.role = ANY($2::text[]) ${canSuspend ? 'AND u.suspended_at IS NULL' : ''}
           AND (u.last_seen_at IS NULL OR u.last_seen_at < NOW() - ($3 || ' days')::interval)
         ORDER BY u.last_seen_at DESC NULLS LAST LIMIT 150`, [chapterId, MEMBER_ROLES, String(days), key]);
      return respondSuccess(res, 200, { data: r.rows });
    }
    if (req.method === 'POST' && body.action === 'send-digest') {
      const r = await sendDigestBatch(pool, { limit: body.limit, chapterId });
      if (!r.ok) return respondError(res, 400, r.reason);
      return respondSuccess(res, 200, { data: r });
    }
    if (req.method === 'POST' && body.action === 'nudge') {
      const r = await sendNudges(pool, admin, chapterId, body.userIds);
      if (!r.ok) return respondError(res, 400, r.reason);
      return respondSuccess(res, 200, { data: r });
    }
    return respondError(res, 404, 'Not found');
  } catch (e) {
    if (isMissingTable(e)) return respondError(res, 503, NOT_READY);
    throw e;
  }
}

module.exports = { handle, sendDigestBatch };
