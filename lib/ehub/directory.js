const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');
const { hasColumns } = require('./schemaCheck');
const privacy = require('./privacy');
const { WANTED_OPTIONS, OFFER_OPTIONS } = require('./cobuild');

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
  const { search, skill, lookingForRole, stage, availability, openToCoBuildOnly, interest, wanted, offering } = req.query;
  const v1 = await hasColumns(pool, 'profiles', ['interests', 'looking_for_options']);
  const canSuspend = await hasColumns(pool, 'users', ['suspended_at']);
  const hasOffer = offering === '1' && await hasColumns(pool, 'profiles', ['offering_options', 'offering_note', 'offering_at']);
  if (offering === '1' && !hasOffer) return respondSuccess(res, 200, { data: [] });
  const hasCb = wanted === '1' && await hasColumns(pool, 'profiles', ['cb_bring', 'cb_hours', 'cb_terms', 'cb_mode']);
  const hasWantedAt = wanted === '1' && await hasColumns(pool, 'profiles', ['wanted_at']);

  let sql = `
    SELECT u.id, u.first_name, u.last_name, u.role,
           p.department, p.year_level, p.skills, p.what_building, p.looking_for, p.bio,
           p.availability, p.stage, p.looking_for_role, p.open_to_co_build, p.profile_image_url
           ${v1 ? ', p.interests, p.looking_for_options' : ''}
           ${hasWantedAt ? ', p.wanted_at' : ''}
           ${hasCb ? ', p.cb_bring, p.cb_hours, p.cb_terms, p.cb_mode' : ''}
           ${hasOffer ? ', p.offering_options, p.offering_note, p.offering_at' : ''}
           ${(wanted === '1' || hasOffer) ? `, (SELECT c.status FROM connections c WHERE (c.requester_id = $2 AND c.recipient_id = u.id) OR (c.requester_id = u.id AND c.recipient_id = $2) ORDER BY c.created_at DESC LIMIT 1) AS connection_status` : ''}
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

  // wanted=1: the "Co-builders wanted" board on the Announcements page. Members who said they are open to
  // co-build, or are looking for a role, a team, a collaborator or a mentor. Same privacy rules as the
  // directory above (blocked, hidden and suspended members never show). Newest first, a short list.
  if (hasOffer) {
    const offerList = OFFER_OPTIONS.map(o => `'${o.replace(/'/g, "''")}'`).join(',');
    sql += ` AND p.offering_options && ARRAY[${offerList}]::text[] ORDER BY COALESCE(p.offering_at, u.created_at) DESC LIMIT 12`;
    const offerRows = await pool.query(sql, params);
    return respondSuccess(res, 200, { data: offerRows.rows });
  }
  if (wanted === '1') {
    const optionList = WANTED_OPTIONS.map(o => `'${o.replace(/'/g, "''")}'`).join(',');
    // Someone who answered "what are you looking for" counts only if they picked a real ask. An answer
    // of just "Just exploring" overrides the older open-to-co-build flag.
    // On the board = a written post (what they are building and who they need), and not answered with only
    // "Just exploring" or "Looking for a mentor".
    sql += ` AND COALESCE(p.what_building, '') <> '' AND COALESCE(p.looking_for_role, '') <> ''`;
    if (v1) sql += ` AND (COALESCE(array_length(p.looking_for_options, 1), 0) = 0 OR p.looking_for_options && ARRAY[${optionList}]::text[])`;
    sql += ` ORDER BY ${hasWantedAt ? 'COALESCE(p.wanted_at, u.created_at)' : 'u.created_at'} DESC LIMIT 12`;
    const wantedRows = await pool.query(sql, params);
    return respondSuccess(res, 200, { data: wantedRows.rows });
  }

  sql += ' ORDER BY u.first_name ASC';

  const result = await pool.query(sql, params);
  return respondSuccess(res, 200, { data: result.rows });
}

module.exports = { handle };
