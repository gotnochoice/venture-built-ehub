const crypto = require('crypto');
const { getPool } = require('../../backend/db');
const { respondError, respondSuccess, applyCors } = require('../../backend/auth');
const { hasColumns } = require('../../backend/ehub/schemaCheck');
const { sendEmail, emailConfigured, layout, esc, SITE_URL } = require('../../backend/email');
const rl = require('../../backend/ratelimit');

// At most 10 reset requests an hour from one address.
const FORGOT_LIMITS = { perIp: 10, windowMinutes: 60, onlyFailed: false };

// POST /api/auth/forgot {email}
// Emails a one-hour link to choose a new password. The answer is always the same whether or
// not the address has an account, so nobody can use this to find out who is a member.
// At most 3 links per account per hour.

const SAME_ANSWER = 'If that email has an account, we\'ve sent a link to choose a new password. It works for one hour. Check your spam folder too.';

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return respondError(res, 405, 'Method not allowed');

  try {
    const email = String((req.body || {}).email || '').trim().toLowerCase();
    if (!email || email.length > 254 || !email.includes('@')) return respondError(res, 400, 'Enter the email address you signed up with.');

    if (!emailConfigured()) {
      return respondError(res, 503, 'Password reset by email isn\'t switched on yet. Please contact the Venture Built team and we\'ll help you get back in.');
    }
    const pool = getPool();
    if (!(await hasColumns(pool, 'password_resets', ['token_hash', 'expires_at']))) {
      return respondError(res, 503, 'Password reset by email isn\'t switched on yet. Please contact the Venture Built team and we\'ll help you get back in.');
    }

    const who = { emailKey: email, ip: rl.clientIp(req) };
    if (await rl.isLimited(pool, 'forgot', who, FORGOT_LIMITS)) return respondSuccess(res, 200, { message: SAME_ANSWER });   // same answer: no hints
    await rl.record(pool, 'forgot', who, true);
    const found = await pool.query('SELECT id, email, first_name FROM users WHERE lower(email) = $1 LIMIT 1', [email]);
    const user = found.rows[0];
    if (user) {
      const recent = await pool.query(
        `SELECT COUNT(*)::int AS n FROM password_resets WHERE user_id = $1 AND created_at > NOW() - INTERVAL '1 hour'`, [user.id]);
      if (recent.rows[0].n < 3) {
        const secret = crypto.randomBytes(32).toString('hex');
        const hash = crypto.createHash('sha256').update(secret).digest('hex');
        await pool.query(
          `INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES ($1, $2, NOW() + INTERVAL '1 hour')`,
          [user.id, hash]
        );
        const link = `${SITE_URL()}/?reset=${secret}`;
        const name = user.first_name ? esc(user.first_name) : 'there';
        await sendEmail({
          to: user.email,
          subject: 'Choose a new password for Venture Built',
          text: `Hi ${user.first_name || 'there'},\n\nUse this link to choose a new password. It works for one hour:\n${link}\n\nIf you didn't ask for this, you can ignore this email and your password stays the same.`,
          html: layout({
            heading: 'Choose a new password',
            bodyHtml: `<p>Hi ${name},</p><p>Someone asked to reset the password for your Venture Built account. Tap the button to choose a new one. The link works for one hour.</p>`,
            buttonText: 'Choose a new password',
            buttonUrl: link,
            footer: 'If you didn\'t ask for this, you can ignore this email. Your password stays the same.',
          }),
        });
      }
    }
    respondSuccess(res, 200, { message: SAME_ANSWER });
  } catch (error) {
    console.error(error);
    respondError(res, 500, 'Something went wrong. Please try again.');
  }
};
