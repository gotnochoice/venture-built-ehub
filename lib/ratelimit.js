const { hasColumns } = require('./ehub/schemaCheck');

// Counting recent sign-in / sign-up attempts, to slow down password guessing and spam.
// Needs database/migrations/security_v1.sql; without it every function here quietly does nothing, so the
// hub keeps working exactly as before. Nothing here ever throws.

// On Vercel the first address in x-forwarded-for is the visitor's.
function clientIp(req) {
  const fwd = String((req.headers && (req.headers['x-forwarded-for'] || req.headers['x-real-ip'])) || '').split(',')[0].trim();
  return (fwd || (req.socket && req.socket.remoteAddress) || '').slice(0, 64) || null;
}

async function ready(pool) {
  return hasColumns(pool, 'auth_attempts', ['kind', 'email_key', 'ip', 'ok', 'created_at']);
}

// Has this email or this address made too many recent attempts of this kind?
// limits: { perEmail, perIp, windowMinutes, onlyFailed }. Returns true if they should be refused.
async function isLimited(pool, kind, { emailKey, ip }, limits) {
  try {
    if (!(await ready(pool))) return false;
    const failed = limits.onlyFailed ? 'AND ok = FALSE' : '';
    if (emailKey && limits.perEmail) {
      const r = await pool.query(
        `SELECT COUNT(*)::int AS n FROM auth_attempts WHERE kind = $1 AND email_key = $2 ${failed}
           AND created_at > NOW() - ($3::int * INTERVAL '1 minute')`, [kind, emailKey, limits.windowMinutes]);
      if (r.rows[0].n >= limits.perEmail) return true;
    }
    if (ip && limits.perIp) {
      const r = await pool.query(
        `SELECT COUNT(*)::int AS n FROM auth_attempts WHERE kind = $1 AND ip = $2 ${failed}
           AND created_at > NOW() - ($3::int * INTERVAL '1 minute')`, [kind, ip, limits.windowMinutes]);
      if (r.rows[0].n >= limits.perIp) return true;
    }
    return false;
  } catch (e) { console.error('[ratelimit]', e && e.message); return false; }
}

async function record(pool, kind, { emailKey, ip }, ok) {
  try {
    if (!(await ready(pool))) return;
    await pool.query('INSERT INTO auth_attempts (kind, email_key, ip, ok) VALUES ($1, $2, $3, $4)', [kind, emailKey || null, ip || null, !!ok]);
    if (Math.random() < 0.02) await pool.query(`DELETE FROM auth_attempts WHERE created_at < NOW() - INTERVAL '2 days'`);   // tidy up now and then
  } catch (e) { console.error('[ratelimit]', e && e.message); }
}

// After a good sign-in, forget that email's earlier wrong guesses.
async function clearFailures(pool, kind, emailKey) {
  try {
    if (emailKey && (await ready(pool))) await pool.query('DELETE FROM auth_attempts WHERE kind = $1 AND email_key = $2 AND ok = FALSE', [kind, emailKey]);
  } catch (e) { /* best effort */ }
}

module.exports = { clientIp, isLimited, record, clearFailures };
