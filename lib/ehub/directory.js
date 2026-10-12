const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');

// GET /api/v1/directory?search=&skill=&lookingForRole=&stage=&availability=&openToCoBuildOnly=1
//
// Chapter-scoped by default (principle 4 of the spec): shows every
// user who shares the requester's chapter_id, minus the requester.
// Visibility is one-directional by role: cohort members (and admins)
// see everyone in the chapter, including community members. Plain
// community members only see each other - not the cohort roster.
// This matches the roles table's "community member: ... limited
// directory access" without needing a separate access flag.
const COHORT_TIER_ROLES = ['cohort_member', 'chapter_admin', 'super_admin'];

async function handle(req, res) {
  if (req.method !== 'GET') return respondError(res, 404, 'Not found');

  const user = requireAuth(req, res);
  if (!user) return;
  if (!user.chapterId) {
    return respondSuccess(res, 200, { data: [] });
  }

  const pool = getPool();
  const { search, skill, lookingForRole, stage, availability, openToCoBuildOnly } = req.query;
  const viewerIsCohortTier = COHORT_TIER_ROLES.includes(user.role);

  let sql = `
    SELECT u.id, u.first_name, u.last_name, u.email, u.role,
           p.department, p.year_level, p.skills, p.what_building, p.looking_for, p.bio,
           p.availability, p.stage, p.looking_for_role, p.open_to_co_build
    FROM users u
    LEFT JOIN profiles p ON p.user_id = u.id
    WHERE u.chapter_id = $1 AND u.id != $2
  `;
  const params = [user.chapterId, user.id];

  if (!viewerIsCohortTier) {
    sql += ` AND u.role NOT IN ('cohort_member', 'chapter_admin', 'super_admin')`;
  }

  if (search) {
    params.push(`%${search}%`);
    sql += ` AND (u.first_name ILIKE $${params.length} OR u.last_name ILIKE $${params.length})`;
  }
  if (skill) {
    params.push(skill);
    sql += ` AND $${params.length} = ANY(p.skills)`;
  }
  if (lookingForRole) {
    params.push(lookingForRole);
    sql += ` AND p.looking_for_role = $${params.length}`;
  }
  if (stage) {
    params.push(stage);
    sql += ` AND p.stage = $${params.length}`;
  }
  if (availability) {
    params.push(availability);
    sql += ` AND p.availability = $${params.length}`;
  }
  if (openToCoBuildOnly === '1') {
    sql += ' AND p.open_to_co_build = true';
  }

  sql += ' ORDER BY u.first_name ASC';

  const result = await pool.query(sql, params);
  return respondSuccess(res, 200, { data: result.rows });
}

module.exports = { handle };
