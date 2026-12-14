const crypto = require('crypto');
const { getPool } = require('../../backend/db');
const { generateToken, hashPassword, respondError, respondSuccess, applyCors } = require('../../backend/auth');
const { verifyGoogleIdToken } = require('../../backend/googleauth');
const { admitIfAcceptedOnMarketingSite, joinClub } = require('../../backend/ehub/memberships');
const { hasColumns } = require('../../backend/ehub/schemaCheck');
const rl = require('../../backend/ratelimit');
const { randomUUID: uuidv4 } = crypto;

const PRIVACY_VERSION = '2026-11b';   // keep in step with api/auth/register.js
const LIMITS = { perIp: 30, windowMinutes: 15, onlyFailed: true };
const SIGNUP_LIMITS = { perIp: 10, windowMinutes: 60, onlyFailed: false };

// GET  /api/auth/google  - { clientId } so the page knows whether to show the Google button (null = not switched on)
// POST /api/auth/google  - { credential, privacyAccepted?, ref? }
//   An email that already has a hub account signs in to it (Google has verified the address, so this is safe).
//   A new email needs the person to agree to the Privacy Notice first (needsConsent), then gets a normal student account.
//   Mentors, employers and co-founder invitees still use the sign-up form, which collects what they need.
module.exports = async (req, res) => {
  if (applyCors(req, res)) return;
  const clientId = process.env.GOOGLE_CLIENT_ID || '';
  if (req.method === 'GET') return respondSuccess(res, 200, { clientId: clientId || null });
  if (req.method !== 'POST') return respondError(res, 405, 'Method not allowed');
  if (!clientId) return respondError(res, 503, 'Google sign-in is not switched on yet.');

  try {
    const body = req.body || {};
    const pool = getPool();
    const who = { emailKey: null, ip: rl.clientIp(req) };
    if (await rl.isLimited(pool, 'google', who, LIMITS)) return respondError(res, 429, 'Too many attempts. Please wait a few minutes and try again.');

    const g = await verifyGoogleIdToken(body.credential, clientId);
    if (!g) { await rl.record(pool, 'google', who, false); return respondError(res, 401, 'We could not confirm your Google sign-in. Please try again.'); }
    if (!g.emailVerified) return respondError(res, 401, 'Your Google email address is not verified.');

    const found = await pool.query('SELECT id, email, first_name, last_name, role, chapter_id FROM users WHERE lower(email) = $1 LIMIT 1', [g.email]);
    let user = found.rows[0];
    let isNew = false;

    if (user) {
      try {
        const s = await pool.query('SELECT suspended_at FROM users WHERE id = $1', [user.id]);
        if (s.rows[0] && s.rows[0].suspended_at) return respondError(res, 403, 'Your account is suspended. If you think this is a mistake, contact the Venture Built team.');
      } catch (e) { /* column not there yet */ }
      pool.query('UPDATE users SET last_seen_at = NOW() WHERE id = $1', [user.id]).catch(() => {});
      if (await hasColumns(pool, 'users', ['email_verified_at'])) pool.query('UPDATE users SET email_verified_at = COALESCE(email_verified_at, NOW()) WHERE id = $1', [user.id]).catch(() => {});
      require('../../backend/ehub/streak').recordVisit(pool, user.id).catch(() => {});
    } else {
      if (body.privacyAccepted !== true) return respondSuccess(res, 200, { needsConsent: true, email: g.email, firstName: g.firstName, lastName: g.lastName });
      if (await rl.isLimited(pool, 'register', { emailKey: g.email, ip: who.ip }, SIGNUP_LIMITS)) return respondError(res, 429, 'Too many accounts were created from your connection just now. Please try again in an hour.');
      await rl.record(pool, 'register', { emailKey: g.email, ip: who.ip }, true);

      const userId = uuidv4();
      // Google accounts get a random password nobody knows; "Forgot password?" lets them set their own later if they want one.
      await pool.query('INSERT INTO users (id, email, password_hash, first_name, last_name) VALUES ($1, $2, $3, $4, $5)',
        [userId, g.email, await hashPassword(crypto.randomBytes(32).toString('hex')), g.firstName, g.lastName]);
      if (await hasColumns(pool, 'users', ['privacy_accepted_at', 'privacy_version'])) await pool.query('UPDATE users SET privacy_accepted_at = NOW(), privacy_version = $1 WHERE id = $2', [PRIVACY_VERSION, userId]);
      if (await hasColumns(pool, 'users', ['email_verified_at'])) await pool.query('UPDATE users SET email_verified_at = NOW() WHERE id = $1', [userId]);
      try {
        const ref = String(body.ref || '').toLowerCase();
        if (/^[0-9a-f]{12}$/.test(ref) && await hasColumns(pool, 'users', ['referred_by'])) {
          const inviter = await pool.query(`SELECT id FROM users WHERE replace(id::text, '-', '') LIKE $1 AND id <> $2 LIMIT 2`, [ref + '%', userId]);
          if (inviter.rows.length === 1) await pool.query('UPDATE users SET referred_by = $1 WHERE id = $2', [inviter.rows[0].id, userId]);
        }
      } catch (e) { /* an invite link problem never stops sign-up */ }
      await pool.query('INSERT INTO profiles (id, user_id) VALUES ($1, $2)', [uuidv4(), userId]);
      const chapterId = (await pool.query('SELECT id FROM chapters ORDER BY created_at ASC LIMIT 1')).rows[0]?.id || null;
      if (chapterId) await pool.query('UPDATE users SET chapter_id = $1 WHERE id = $2', [chapterId, userId]);
      let role = 'community_member';
      if (chapterId) {
        const admit = await admitIfAcceptedOnMarketingSite(pool, { id: userId, email: g.email, chapterId });
        if (admit) role = admit.kind === 'club_track' ? 'club_member' : 'cohort_member';
      }
      if (role === 'community_member' && chapterId) { try { await joinClub(pool, userId, chapterId); role = 'club_member'; } catch (e) { console.error('[join-club]', e && e.message); } }
      user = { id: userId, email: g.email, first_name: g.firstName, last_name: g.lastName, role, chapter_id: chapterId };
      isNew = true;
    }

    const token = generateToken({ id: user.id, email: user.email, role: user.role, chapterId: user.chapter_id });
    respondSuccess(res, isNew ? 201 : 200, { message: 'Login successful', isNew, token, user: { id: user.id, email: user.email, firstName: user.first_name, lastName: user.last_name, role: user.role, chapterId: user.chapter_id } });
  } catch (error) {
    console.error('[google-auth]', error && error.message);
    respondError(res, 500, 'Google sign-in failed');
  }
};
