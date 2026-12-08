const { getPool } = require('../../backend/db');
const { generateToken, verifyPassword, respondError, respondSuccess, applyCors } = require('../../backend/auth');
const rl = require('../../backend/ratelimit');

// 5 wrong passwords for one email, or 20 from one address, locks sign-in for 15 minutes.
const LIMITS = { perEmail: 5, perIp: 20, windowMinutes: 15, onlyFailed: true };

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;

  if (req.method !== 'POST') {
    return respondError(res, 405, 'Method not allowed');
  }

  try {
    const { email, password } = req.body || {};

    if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
      return respondError(res, 400, 'Please enter your email and password.');
    }
    if (email.length > 254 || password.length > 200) return respondError(res, 401, 'Invalid credentials');

    const pool = getPool();
    const who = { emailKey: email.trim().toLowerCase(), ip: rl.clientIp(req) };
    if (await rl.isLimited(pool, 'login', who, LIMITS)) {
      return respondError(res, 429, 'Too many sign-in attempts. Please wait 15 minutes and try again, or use "Forgot password?".');
    }

    // Emails are matched without regard to capital letters.
    const result = await pool.query(
      'SELECT id, email, password_hash, first_name, last_name, role, chapter_id FROM users WHERE lower(email) = $1 LIMIT 1',
      [who.emailKey]
    );
    const user = result.rows[0];

    if (!user) {
      await rl.record(pool, 'login', who, false);
      return respondError(res, 401, 'Invalid credentials');
    }

    const passwordMatch = await verifyPassword(password, user.password_hash);
    if (!passwordMatch) {
      await rl.record(pool, 'login', who, false);
      return respondError(res, 401, 'Invalid credentials');
    }
    await rl.clearFailures(pool, 'login', who.emailKey);

    // Suspended accounts can't sign in (column added by database/migrations/safety_v1.sql).
    try {
      const s = await pool.query('SELECT suspended_at FROM users WHERE id = $1', [user.id]);
      if (s.rows[0] && s.rows[0].suspended_at) {
        return respondError(res, 403, 'Your account is suspended. If you think this is a mistake, contact the Venture Built team.');
      }
    } catch (e) { /* column not there yet */ }

    // Best-effort "last seen" bump (column added by database/migrations/messaging_v1.sql).
    pool.query('UPDATE users SET last_seen_at = NOW() WHERE id = $1', [user.id]).catch(() => {});
    require('../../backend/ehub/streak').recordVisit(pool, user.id).catch(() => {});

    const token = generateToken({ id: user.id, email: user.email, role: user.role, chapterId: user.chapter_id });

    respondSuccess(res, 200, {
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.first_name,
        lastName: user.last_name,
        role: user.role,
        chapterId: user.chapter_id
      }
    });
  } catch (error) {
    console.error(error);
    respondError(res, 500, 'Login failed');
  }
};
