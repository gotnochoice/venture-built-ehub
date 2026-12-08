// Phone alerts (web push). Everything here is best-effort and NEVER throws: if alerts are not set up, or a phone
// cannot be reached, whatever caused the alert (a message, a connection...) carries on exactly as before.
//
// Needs (in Vercel): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY. Optional: VAPID_SUBJECT (defaults to SITE_URL).
// And database/migrations/growth_v1.sql. Which kinds of alert a member gets follows their Notification settings.
const { SITE_URL } = require('./email');

let wp = null;
const lib = () => (wp = wp || require('web-push'));
const configured = () => !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
const subject = () => process.env.VAPID_SUBJECT || SITE_URL();

const withTimeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms))]);

async function tableReady(pool) {
  try { await pool.query('SELECT 1 FROM push_subscriptions LIMIT 1'); return true; } catch (e) { return false; }
}

// Which of these people want this kind of alert right now? (switched off in Notifications, or paused)
async function wanting(pool, userIds, category) {
  if (!userIds.length) return [];
  if (!category) return userIds;
  try {
    const r = await pool.query(
      `SELECT user_id FROM notification_prefs WHERE user_id = ANY($1::uuid[])
         AND ((prefs->>$2) = 'false' OR (paused_until IS NOT NULL AND paused_until > NOW()))`, [userIds, category]);
    const off = new Set(r.rows.map(x => x.user_id));
    return userIds.filter(id => !off.has(id));
  } catch (e) { return userIds; }   // no settings table yet: everyone is on
}

// Send to specific members. payload: { title, body, url, tag, category }
async function notify(pool, userIds, payload, { waitMs = 2500, exclude } = {}) {
  try {
    if (!configured() || !userIds || !userIds.length) return { sent: 0 };
    let ids = [...new Set(userIds)].filter(id => id && id !== exclude).slice(0, 500);
    ids = await wanting(pool, ids, payload.category);
    if (!ids.length || !(await tableReady(pool))) return { sent: 0 };
    const subs = (await pool.query('SELECT id, user_id, endpoint, p256dh, auth, failures FROM push_subscriptions WHERE user_id = ANY($1::uuid[])', [ids])).rows;
    if (!subs.length) return { sent: 0 };
    const body = JSON.stringify({ title: String(payload.title || 'Venture Built').slice(0, 80), body: String(payload.body || '').slice(0, 160), url: payload.url || '/', tag: payload.tag || undefined });
    let sent = 0;
    const one = async (s) => {
      try {
        await lib().sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, {
          TTL: 60 * 60 * 24, urgency: payload.urgency || 'normal', vapidDetails: { subject: subject(), publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY },
        });
        sent++;
        await pool.query('UPDATE push_subscriptions SET last_sent_at = NOW(), failures = 0 WHERE id = $1', [s.id]).catch(() => {});
      } catch (e) {
        const gone = e && (e.statusCode === 404 || e.statusCode === 410);
        if (gone || (s.failures || 0) >= 4) await pool.query('DELETE FROM push_subscriptions WHERE id = $1', [s.id]).catch(() => {});
        else await pool.query('UPDATE push_subscriptions SET failures = failures + 1 WHERE id = $1', [s.id]).catch(() => {});
      }
    };
    const work = (async () => { for (let i = 0; i < subs.length; i += 20) await Promise.all(subs.slice(i, i + 20).map(one)); })();
    await withTimeout(work, waitMs);
    return { sent };
  } catch (e) { console.error('[push]', e && e.message); return { sent: 0 }; }
}

// Send to a chapter (optionally one cohort / cohort tier only). Only people with a phone subscribed are touched.
const MEMBER_ROLES = ['community_member', 'club_member', 'cohort_member'];
const COHORT_TIER = ['club_member', 'cohort_member'];
async function notifyAudience(pool, a, payload, opts) {
  try {
    if (!configured() || !(await tableReady(pool))) return { sent: 0 };
    const params = [a.chapterId, a.audience === 'cohort' ? (a.cohortId ? COHORT_TIER : ['cohort_member']) : MEMBER_ROLES];
    let where = 'u.chapter_id = $1 AND u.role = ANY($2::text[])';
    try { await pool.query('SELECT suspended_at FROM users LIMIT 0'); where += ' AND u.suspended_at IS NULL'; } catch (e) {}
    if (a.cohortId) { params.push(a.cohortId); where += ` AND EXISTS (SELECT 1 FROM memberships m WHERE m.cohort_id = $${params.length}::uuid AND m.user_id = u.id AND m.status IN ('admitted','graduated'))`; }
    const ids = (await pool.query(`SELECT DISTINCT u.id FROM users u JOIN push_subscriptions s ON s.user_id = u.id WHERE ${where} LIMIT 500`, params)).rows.map(r => r.id);
    return await notify(pool, ids, payload, { ...opts, exclude: a.exclude });
  } catch (e) { console.error('[push audience]', e && e.message); return { sent: 0 }; }
}

module.exports = { configured, notify, notifyAudience, subject };
