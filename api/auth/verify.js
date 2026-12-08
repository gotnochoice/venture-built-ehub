const { getPool } = require('../../backend/db');
const { respondError, respondSuccess, applyCors, verifyToken } = require('../../backend/auth');
const { emailConfigured } = require('../../backend/email');
const v = require('../../backend/ehub/verification');

// GET  /api/auth/verify                    (signed in) - {available, verified}
// POST /api/auth/verify {action:'send'}    (signed in) - email me a fresh confirmation link
// POST /api/auth/verify {token}            (anyone with the link) - confirm the address
module.exports = async (req, res) => {
  if (applyCors(req, res)) return;
  try {
    const pool = getPool();

    if (req.method === 'GET') {
      const user = verifyToken(req);
      if (!user) return respondError(res, 401, 'Unauthorized');
      if (!(await v.ready(pool)) || !emailConfigured()) return respondSuccess(res, 200, { available: false, verified: true });
      const r = await pool.query('SELECT email_verified_at FROM users WHERE id = $1', [user.id]);
      return respondSuccess(res, 200, { available: true, verified: !!(r.rows[0] && r.rows[0].email_verified_at) });
    }

    if (req.method !== 'POST') return respondError(res, 405, 'Method not allowed');
    const body = req.body || {};

    if (body.action === 'send') {
      const user = verifyToken(req);
      if (!user) return respondError(res, 401, 'Unauthorized');
      if (!emailConfigured() || !(await v.ready(pool))) return respondError(res, 503, 'Email confirmation isn\'t switched on yet.');
      const r = await v.sendVerificationEmail(pool, user);
      if (r.sent) return respondSuccess(res, 200, { message: 'We\'ve sent you a link. Check your inbox (and spam) and open it to confirm.' });
      if (r.reason === 'already_verified') return respondSuccess(res, 200, { message: 'Your email is already confirmed.' });
      if (r.reason === 'rate_limited') return respondError(res, 429, 'We\'ve already sent a few links. Please check your inbox and spam, or try again in an hour.');
      return respondError(res, 502, 'We couldn\'t send that email right now. Please try again later.');
    }

    const out = await v.verifyFromToken(pool, body.token);
    if (!out.ok) return respondError(res, 400, out.error);
    respondSuccess(res, 200, { message: 'Thanks, your email is confirmed.' });
  } catch (error) {
    console.error(error);
    respondError(res, 500, 'Something went wrong. Please try again.');
  }
};
