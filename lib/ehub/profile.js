const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');

// GET   /api/v1/profile  - my own profile (the `profiles` row every
//                           user gets created with at registration)
// PATCH /api/v1/profile  - edit it: what I'm building, skills,
//                           what I'm looking for, bio
//
// Deliberately no /:id segment here - the user is always identified
// from the auth token, never from the URL. (A deployed instance of
// this app was observed never invoking this function at all for the
// old /api/v1/profile/me shape - Vercel's routing swallowed the extra
// segment before it reached our code - so this also sidesteps that.)
async function handle(req, res) {
  const pool = getPool();
  const user = requireAuth(req, res);
  if (!user) return;

  if (req.method === 'GET') {
    const result = await pool.query('SELECT * FROM profiles WHERE user_id = $1', [user.id]);
    return respondSuccess(res, 200, { data: result.rows[0] || null });
  }

  if (req.method === 'PATCH') {
    const {
      department, yearLevel, skills, whatBuilding, lookingFor, bio,
      availability, stage, lookingForRole, openToCoBuild,
    } = req.body || {};
    const result = await pool.query(
      `UPDATE profiles SET
         department = COALESCE($1, department),
         year_level = COALESCE($2, year_level),
         skills = COALESCE($3, skills),
         what_building = COALESCE($4, what_building),
         looking_for = COALESCE($5, looking_for),
         bio = COALESCE($6, bio),
         availability = COALESCE($7, availability),
         stage = COALESCE($8, stage),
         looking_for_role = COALESCE($9, looking_for_role),
         open_to_co_build = COALESCE($10, open_to_co_build),
         updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $11
       RETURNING *`,
      [
        department ?? null, yearLevel ?? null, skills ?? null, whatBuilding ?? null,
        lookingFor ?? null, bio ?? null, availability ?? null, stage ?? null,
        lookingForRole ?? null, openToCoBuild ?? null, user.id,
      ]
    );
    return respondSuccess(res, 200, { data: result.rows[0] });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
