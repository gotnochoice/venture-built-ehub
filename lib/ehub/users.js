const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireRole } = require('./access');

// GET /api/v1/users?email=...  - look up a user by email (admin only,
// used for admitting a student into a cohort by email instead of a
// raw user id).
async function handle(req, res, { id }) {
  const pool = getPool();

  if (req.method === 'GET' && !id) {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;

    const { email } = req.query;
    if (!email) return respondError(res, 400, 'email is required');

    const result = await pool.query(
      'SELECT id, email, first_name, last_name, role, chapter_id FROM users WHERE email = $1',
      [email]
    );
    return respondSuccess(res, 200, { data: result.rows[0] || null });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
