const crypto = require('crypto');
const { hasColumns } = require('./schemaCheck');
const { sendEmail, emailConfigured, layout, esc, SITE_URL } = require('../email');
const { getHighlights, highlightsHtml, highlightsText } = require('./hubHighlights');

// Email verification: a link proves the member owns the address on their account.
// Verifying never blocks anyone; it just makes the address trustworthy for later emails.

const MAX_PER_HOUR = 3;

async function ready(pool) {
  return hasColumns(pool, 'users', ['email_verified_at']) && hasColumns(pool, 'email_verifications', ['token_hash', 'expires_at']);
}

// Sends a fresh link unless the member is already verified or asked too often.
// Returns {sent:true} or {sent:false, reason}.
async function sendVerificationEmail(pool, user) {
  if (!emailConfigured()) return { sent: false, reason: 'not_configured' };
  if (!(await ready(pool))) return { sent: false, reason: 'not_ready' };
  const u = await pool.query('SELECT id, email, first_name, email_verified_at, chapter_id FROM users WHERE id = $1', [user.id]);
  const row = u.rows[0];
  if (!row) return { sent: false, reason: 'no_user' };
  if (row.email_verified_at) return { sent: false, reason: 'already_verified' };
  const recent = await pool.query(
    `SELECT COUNT(*)::int AS n FROM email_verifications WHERE user_id = $1 AND created_at > NOW() - INTERVAL '1 hour'`, [row.id]);
  if (recent.rows[0].n >= MAX_PER_HOUR) return { sent: false, reason: 'rate_limited' };

  const secret = crypto.randomBytes(32).toString('hex');
  const hash = crypto.createHash('sha256').update(secret).digest('hex');
  await pool.query(
    `INSERT INTO email_verifications (user_id, email, token_hash, expires_at) VALUES ($1, $2, $3, NOW() + INTERVAL '48 hours')`,
    [row.id, row.email.toLowerCase(), hash]
  );
  const link = `${SITE_URL()}/?verify=${secret}`;
  const highlights = await getHighlights(pool, row.chapter_id);
  const result = await sendEmail({
    to: row.email,
    subject: 'Confirm your email for Venture Built',
    text: `Hi ${row.first_name || 'there'},\n\nPlease confirm this is your email address by opening this link (it works for 48 hours):\n${link}\n\nIf you didn't create a Venture Built account, you can ignore this email.${highlightsText(highlights)}`,
    html: layout({
      heading: 'Confirm your email',
      bodyHtml: `<p>Hi ${esc(row.first_name || 'there')},</p><p>Please confirm this is your email address. It lets us reach you if you ever forget your password. The link works for 48 hours.</p>${highlightsHtml(highlights)}`,
      buttonText: 'Confirm my email',
      buttonUrl: link,
      footer: 'If you didn\'t create a Venture Built account, you can ignore this email.',
    }),
  });
  return result.ok ? { sent: true } : { sent: false, reason: result.reason };
}

// Marks the address verified from a link's secret. Returns {ok:true} or {ok:false, error}.
async function verifyFromToken(pool, token) {
  if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) return { ok: false, error: 'This link isn\'t valid. Ask for a new one from your dashboard.' };
  if (!(await ready(pool))) return { ok: false, error: 'Email verification isn\'t switched on yet.' };
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  const r = await pool.query(
    `SELECT v.id, v.user_id, v.email, u.email AS current_email FROM email_verifications v JOIN users u ON u.id = v.user_id
     WHERE v.token_hash = $1 AND v.used_at IS NULL AND v.expires_at > NOW() LIMIT 1`, [hash]);
  const v = r.rows[0];
  if (!v) return { ok: false, error: 'This link has expired or was already used. Ask for a new one from your dashboard.' };
  if (String(v.current_email).toLowerCase() !== String(v.email).toLowerCase()) return { ok: false, error: 'This link was for a different email address. Ask for a new one from your dashboard.' };
  await pool.query('UPDATE users SET email_verified_at = COALESCE(email_verified_at, NOW()) WHERE id = $1', [v.user_id]);
  await pool.query('UPDATE email_verifications SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL', [v.user_id]);
  return { ok: true };
}

// Used when someone proves they own the inbox another way (e.g. a password-reset link).
async function markVerified(pool, userId) {
  try {
    if (await hasColumns(pool, 'users', ['email_verified_at'])) {
      await pool.query('UPDATE users SET email_verified_at = COALESCE(email_verified_at, NOW()) WHERE id = $1', [userId]);
    }
  } catch (e) { /* best effort */ }
}

module.exports = { ready, sendVerificationEmail, verifyFromToken, markVerified };
