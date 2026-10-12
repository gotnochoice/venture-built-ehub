const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');

// GET /api/v1/directory?search=&skill=&lookingFor=
//
// Chapter-scoped by default (principle 4 of the spec): shows every
// user who shares the requester's chapter_id, minus the requester.
// With one chapter live today this already covers "the whole
// community" in practice; cross-chapter discovery can widen this
// query later without changing its shape.
async function handle(req, res) {
  if (req.method !== 'GET') return respondError(res, 404, 'Not found');

  const user = requireAuth(req, res);
  if (!user) return;
  if (!user.chapterId) {
    return respondSuccess(res, 200, { data: [] });
  }

  const pool = getPool();
  const { search, skill, lookingFor } = req.query;

  let sql = `
    SELECT u.id, u.first_name, u.last_name, u.email,
           p.department, p.year_level, p.skills, p.what_building, p.looking_for, p.bio
    FROM users u
    LEFT JOIN profiles p ON p.user_id = u.id
    WHERE u.chapter_id = $1 AND u.id != $2
  `;
  const params = [user.chapterId, user.id];

  if (search) {
    params.push(`%${search}%`);
    sql += ` AND (u.first_name ILIKE $${params.length} OR u.last_name ILIKE $${params.length})`;
  }
  if (skill) {
    params.push(skill);
    sql += ` AND $${params.length} = ANY(p.skills)`;
  }
  if (lookingFor) {
    params.push(`%${lookingFor}%`);
    sql += ` AND p.looking_for ILIKE $${params.length}`;
  }

  sql += ' ORDER BY u.first_name ASC';

  const result = await pool.query(sql, params);
  return respondSuccess(res, 200, { data: result.rows });
}

module.exports = { handle };
