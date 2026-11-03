const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');
const { hasColumns } = require('./schemaCheck');
const privacy = require('./privacy');

// Privacy: never return other members' email addresses to members - people
// reach each other through co-builder requests and Messages, not inboxes.
// (Admin-only endpoints still include email for admissions and support.)
// GET /api/v1/directory?search=&skill=&lookingForRole=&stage=&availability=&openToCoBuildOnly=1
//
// Chapter-scoped by default (principle 4 of the spec): shows every
// user who shares the requester's chapter_id, minus the requester.
// Open both ways: community members can see who's in the cohort
// (and who isn't) - u.role comes back on every row so the UI can
// badge each person as "Cohort Member" or "Community".
async function handle(req, res) {
  if (req.method !== 'GET') return respondError(res, 404, 'Not found');

  const user = requireAuth(req, res);
  if (!user) return;
  if (!user.chapterId) {
    return respondSuccess(res, 200, { data: [] });
  }

  const pool = getPool();
  const { search, skill, lookingForRole, stage, availability, openToCoBuildOnly, interest } = req.query;
  const v1 = await hasColumns(pool, 'profiles', ['interests', 'looking_for_options']);
  const canSuspend = await hasColumns(pool, 'users', ['suspended_at']);

  let sql = `
    SELECT u.id, u.first_name, u.last_name, u.role,
           p.department, p.year_level, p.skills, p.what_building, p.looking_for, p.bio,
           p.availability, p.stage, p.looking_for_role, p.open_to_co_build, p.profile_image_url
           ${v1 ? ', p.interests, p.looking_for_options' : ''}
    FROM users u
    LEFT JOIN profiles p ON p.user_id = u.id
    WHERE u.chapter_id = $1 AND u.id != $2 ${canSuspend ? 'AND u.suspended_at IS NULL' : ''}
  `;
  const params = [user.chapterId, user.id];
  // Members who've blocked you (or you them) never show; members who chose to hide stay visible only to their connections.
  if (await privacy.ready(pool)) {
    sql += ` ${privacy.notBlockedSql('$2', 'u.id')} ${privacy.visibleSql('u.id', "EXISTS (SELECT 1 FROM connections c WHERE c.status = 'accepted' AND ((c.requester_id = $2 AND c.recipient_id = u.id) OR (c.requester_id = u.id AND c.recipient_id = $2)))")}`;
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
  if (interest && v1) {
    params.push(interest);
    sql += ` AND $${params.length} = ANY(p.interests)`;
  }
  if (openToCoBuildOnly === '1') {
    sql += ' AND p.open_to_co_build = true';
  }

  sql += ' ORDER BY u.first_name ASC';

  const result = await pool.query(sql, params);
  return respondSuccess(res, 200, { data: result.rows });
}

module.exports = { handle };
