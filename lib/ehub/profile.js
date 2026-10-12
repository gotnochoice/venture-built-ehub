const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');

// GET   /api/v1/profile/me  - my own profile (the `profiles` row every
//                              user gets created with at registration)
// PATCH /api/v1/profile/me  - edit it: what I'm building, skills,
//                              what I'm looking for, bio
async function handle(req, res, { id }) {
  if (id !== 'me') return respondError(res, 404, 'Not found');
  const pool = getPool();
  const user = requireAuth(req, res);
  if (!user) return;

  if (req.method === 'GET') {
    const result = await pool.query('SELECT * FROM profiles WHERE user_id = $1', [user.id]);
    return respondSuccess(res, 200, { data: result.rows[0] || null });
  }

  if (req.method === 'PATCH') {
    const { department, yearLevel, skills, whatBuilding, lookingFor, bio } = req.body || {};
    const result = await pool.query(
      `UPDATE profiles SET
         department = COALESCE($1, department),
         year_level = COALESCE($2, year_level),
         skills = COALESCE($3, skills),
         what_building = COALESCE($4, what_building),
         looking_for = COALESCE($5, looking_for),
         bio = COALESCE($6, bio),
         updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $7
       RETURNING *`,
      [department ?? null, yearLevel ?? null, skills ?? null, whatBuilding ?? null, lookingFor ?? null, bio ?? null, user.id]
    );
    return respondSuccess(res, 200, { data: result.rows[0] });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
