const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');
const push = require('../push');
const { SITE_URL } = require('../email');

// GET  /api/v1/growth                                       - what the phone-alerts and invite cards need
// POST /api/v1/growth {action:'subscribe', subscription}    - this phone turns alerts on
// POST /api/v1/growth {action:'unsubscribe', endpoint}      - this phone turns alerts off
// POST /api/v1/growth {action:'test'}                       - send myself a test alert
// POST /api/v1/growth {action:'vapid-keys'}                 - super admin: make a fresh key pair to paste into Vercel
const inviteCode = (id) => String(id).replace(/-/g, '').slice(0, 12);

async function tableReady(pool) { try { await pool.query('SELECT 1 FROM push_subscriptions LIMIT 1'); return true; } catch (e) { return false; } }
async function n(pool, sql, p) { try { return (await pool.query(sql, p)).rows[0].n || 0; } catch (e) { return 0; } }

async function handle(req, res) {
  const user = requireAuth(req, res); if (!user) return;
  const pool = getPool();

  if (req.method === 'GET') {
    const ready = await tableReady(pool);
    const whatsapp = /^https:\/\/(chat\.whatsapp\.com|wa\.me|whatsapp\.com)\//i.test(process.env.WHATSAPP_COMMUNITY_URL || '') ? process.env.WHATSAPP_COMMUNITY_URL : null;
    return respondSuccess(res, 200, { data: {
      push: {
        configured: push.configured() && ready,
        publicKey: push.configured() ? process.env.VAPID_PUBLIC_KEY : null,
        subscribed: ready ? (await n(pool, 'SELECT COUNT(*)::int AS n FROM push_subscriptions WHERE user_id = $1', [user.id])) > 0 : false,
      },
      whatsappUrl: whatsapp,
      invite: { code: inviteCode(user.id), link: `${SITE_URL()}/?ref=${inviteCode(user.id)}`, invited: await n(pool, 'SELECT COUNT(*)::int AS n FROM users WHERE referred_by = $1', [user.id]) },
    } });
  }
  if (req.method !== 'POST') return respondError(res, 404, 'Not found');
  const b = req.body || {};

  if (b.action === 'subscribe') {
    if (!push.configured() || !(await tableReady(pool))) return respondError(res, 503, 'Phone alerts are not switched on yet.');
    const s = b.subscription || {}, k = s.keys || {};
    if (typeof s.endpoint !== 'string' || !/^https:\/\//i.test(s.endpoint) || s.endpoint.length > 900 || typeof k.p256dh !== 'string' || typeof k.auth !== 'string' || k.p256dh.length > 200 || k.auth.length > 100) {
      return respondError(res, 400, 'That does not look like a valid phone subscription.');
    }
    await pool.query(
      `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (endpoint) DO UPDATE SET user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, failures = 0`,
      [user.id, s.endpoint, k.p256dh, k.auth, String(req.headers['user-agent'] || '').slice(0, 200)]);
    // keep at most 5 devices per member (the newest win)
    await pool.query('DELETE FROM push_subscriptions WHERE user_id = $1 AND id NOT IN (SELECT id FROM push_subscriptions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 5)', [user.id]);
    return respondSuccess(res, 200, { ok: true });
  }
  if (b.action === 'unsubscribe') {
    if (await tableReady(pool)) await pool.query('DELETE FROM push_subscriptions WHERE user_id = $1 AND ($2::text IS NULL OR endpoint = $2)', [user.id, typeof b.endpoint === 'string' ? b.endpoint : null]);
    return respondSuccess(res, 200, { ok: true });
  }
  if (b.action === 'test') {
    if (!push.configured() || !(await tableReady(pool))) return respondError(res, 503, 'Phone alerts are not switched on yet.');
    const r = await push.notify(pool, [user.id], { title: 'Phone alerts are on', body: 'You will see replies, connections and new opportunities here.', url: '/dashboard', tag: 'test' }, { waitMs: 6000 });
    return respondSuccess(res, 200, { ok: true, sent: r.sent });
  }
  if (b.action === 'vapid-keys') {
    if (user.role !== 'super_admin') return respondError(res, 403, 'Only a super admin can do this.');
    const k = require('web-push').generateVAPIDKeys();
    return respondSuccess(res, 200, { data: { VAPID_PUBLIC_KEY: k.publicKey, VAPID_PRIVATE_KEY: k.privateKey, VAPID_SUBJECT: SITE_URL(), alreadySet: push.configured() } });
  }
  return respondError(res, 404, 'Not found');
}

module.exports = { handle, inviteCode };
