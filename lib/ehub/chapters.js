const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole } = require('./access');
const { randomUUID: uuidv4 } = require('crypto');   // Node's built-in

// GET /api/v1/chapters      - list chapters (any logged-in user)
// POST /api/v1/chapters     - create a chapter (super_admin only)
async function handle(req, res, { id }) {
  const pool = getPool();

  if (req.method === 'GET' && !id) {
    if (!requireAuth(req, res)) return;
    const result = await pool.query(
      `SELECT c.id, c.name, c.slug, c.created_at, u.name AS university_name
       FROM chapters c JOIN universities u ON u.id = c.university_id
       ORDER BY c.created_at ASC`
    );
    return respondSuccess(res, 200, { data: result.rows });
  }

  if (req.method === 'POST' && !id) {
    const user = requireRole(req, res, ['super_admin']);
    if (!user) return;

    const { universityName, name, slug } = req.body || {};
    if (!universityName || !name || !slug) {
      return respondError(res, 400, 'universityName, name, and slug are required');
    }

    let university = await pool.query('SELECT id FROM universities WHERE name = $1', [universityName]);
    let universityId;
    if (university.rows.length > 0) {
      universityId = university.rows[0].id;
    } else {
      universityId = uuidv4();
      await pool.query('INSERT INTO universities (id, name) VALUES ($1, $2)', [universityId, universityName]);
    }

    const chapterId = uuidv4();
    try {
      await pool.query(
        'INSERT INTO chapters (id, university_id, name, slug) VALUES ($1, $2, $3, $4)',
        [chapterId, universityId, name, slug]
      );
    } catch (err) {
      if (err.code === '23505') { // unique_violation on slug
        return respondError(res, 409, 'A chapter with that slug already exists');
      }
      throw err;
    }

    return respondSuccess(res, 201, { id: chapterId, universityId, name, slug });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
