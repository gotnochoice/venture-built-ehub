const crypto = require('crypto');
const { getPool } = require('../../backend/db');
const { hashPassword, respondError, respondSuccess, applyCors } = require('../../backend/auth');
const { hasColumns } = require('../../backend/ehub/schemaCheck');
const { markVerified } = require('../../backend/ehub/verification');

// POST /api/auth/reset {token, password}
// Sets a new password from the emailed link. A link works once and only for an hour.
module.exports = async (req, res) => {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return respondError(res, 405, 'Method not allowed');

  try {
    const { token, password } = req.body || {};
    if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) return respondError(res, 400, 'This link isn\'t valid. Please ask for a new one.');
    if (typeof password !== 'string' || password.length < 8) return respondError(res, 400, 'Choose a password with at least 8 characters.');
    if (password.length > 200) return respondError(res, 400, 'That password is too long.');

    const pool = getPool();
    if (!(await hasColumns(pool, 'password_resets', ['token_hash', 'expires_at', 'used_at']))) {
      return respondError(res, 503, 'Password reset isn\'t switched on yet.');
    }
    const hash = crypto.createHash('sha256').update(token).digest('hex');
    const row = await pool.query(
      `SELECT id, user_id FROM password_resets WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW() LIMIT 1`, [hash]);
    const reset = row.rows[0];
    if (!reset) return respondError(res, 400, 'This link has expired or was already used. Please ask for a new one.');

    const passwordHash = await hashPassword(password);
    await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, reset.user_id]);
    // This link is spent, and any other links for this account stop working too.
    await pool.query('UPDATE password_resets SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL', [reset.user_id]);
    await markVerified(pool, reset.user_id);   // they opened a link sent to their inbox, so the address is theirs
    respondSuccess(res, 200, { message: 'Your password has been changed. You can sign in now.' });
  } catch (error) {
    console.error(error);
    respondError(res, 500, 'Something went wrong. Please try again.');
  }
};
