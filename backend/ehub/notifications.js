const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');

// GET /api/v1/notifications        - my settings: {prefs: {...}, pausedUntil}
// PUT /api/v1/notifications {prefs?, pausedUntil?}   - save them (only the keys sent change)
//
// Everything defaults to ON. Settings only decide which pop-ups a member sees;
// they never hide anything from the Messages, Community or Announcements pages.

const KEYS = ['messages', 'connections', 'announcements', 'feedback', 'replies', 'opportunities', 'cobuilders', 'offers', 'digest', 'streak'];
const MAX_PAUSE_MS = 7 * 24 * 3600 * 1000;
const isMissingTable = (e) => e && e.code === '42P01';

function withDefaults(stored) {
  const prefs = {};
  KEYS.forEach(k => { prefs[k] = !stored || stored[k] !== false; });
  return prefs;
}

async function handle(req, res) {
  const user = requireAuth(req, res);
  if (!user) return;
  const pool = getPool();
  try {
    if (req.method === 'GET') {
      const r = await pool.query(
        `SELECT prefs, CASE WHEN paused_until > NOW() THEN paused_until END AS paused_until
         FROM notification_prefs WHERE user_id = $1`,
        [user.id]
      );
      const row = r.rows[0];
      return respondSuccess(res, 200, {
        prefs: withDefaults(row && row.prefs),
        pausedUntil: row && row.paused_until ? new Date(row.paused_until).toISOString() : null,
      });
    }

    if (req.method === 'PUT') {
      const body = req.body || {};
      const current = await pool.query('SELECT prefs FROM notification_prefs WHERE user_id = $1', [user.id]);
      const prefs = withDefaults(current.rows[0] && current.rows[0].prefs);
      if (body.prefs && typeof body.prefs === 'object') {
        for (const k of KEYS) if (typeof body.prefs[k] === 'boolean') prefs[k] = body.prefs[k];
      }
      let pausedUntil;       // undefined = leave as is
      if ('pausedUntil' in body) {
        if (body.pausedUntil === null) pausedUntil = null;
        else {
          const t = Date.parse(body.pausedUntil);
          if (isNaN(t) || t > Date.now() + MAX_PAUSE_MS) return respondError(res, 400, 'Choose a pause of up to 7 days');
          pausedUntil = t <= Date.now() ? null : new Date(t).toISOString();
        }
      }
      await pool.query(
        `INSERT INTO notification_prefs (user_id, prefs, paused_until, updated_at)
         VALUES ($1, $2::jsonb, CASE WHEN $4 THEN $3::timestamptz ELSE NULL END, NOW())
         ON CONFLICT (user_id) DO UPDATE SET
           prefs = $2::jsonb,
           paused_until = CASE WHEN $4 THEN $3::timestamptz ELSE notification_prefs.paused_until END,
           updated_at = NOW()`,
        [user.id, JSON.stringify(prefs), pausedUntil || null, pausedUntil !== undefined]
      );
      return respondSuccess(res, 200, { ok: true });
    }

    return respondError(res, 404, 'Not found');
  } catch (e) {
    if (isMissingTable(e)) {
      if (req.method === 'GET') return respondSuccess(res, 200, { prefs: withDefaults(null), pausedUntil: null, unavailable: true });
      return respondError(res, 503, 'Notification settings aren\'t switched on yet. They\'ll be saved on this device for now.');
    }
    throw e;
  }
}

module.exports = { handle };
