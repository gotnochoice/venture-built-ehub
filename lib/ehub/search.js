const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');
const { hasColumns } = require('./schemaCheck');
const privacy = require('./privacy');

// GET /api/v1/search?q=fintech designer
//
// One search across people, projects, Community rooms, problems and opportunities.
// Every word must match somewhere in an item (so "fintech designer" narrows),
// case-insensitive. Results follow the same visibility rules as the rest of the hub:
//   people / projects : same chapter, or an accepted connection; never suspended
//                       members or admin-hidden projects
//   rooms             : network-wide rooms and my chapter's, not archived
//   problems          : open to everyone or my chapter, not archived
//   opportunities     : my chapter, published and not past their deadline
// Message text is never searched, and email addresses are never returned.

const PER_TYPE = 6;
const MAX_WORDS = 5;

// Turn "fintech  UI/UX" into ILIKE patterns, escaping % _ and \ so people can't wildcard.
function patterns(q) {
  return q.trim().split(/\s+/).filter(Boolean).slice(0, MAX_WORDS)
    .map(w => '%' + w.replace(/[\\%_]/g, '\\$&') + '%');
}

async function section(fn) {
  try { return await fn(); }
  catch (e) {
    if (e && (e.code === '42P01' || e.code === '42703')) return null;   // that feature isn't switched on yet
    throw e;
  }
}

async function handle(req, res) {
  if (req.method !== 'GET') return respondError(res, 404, 'Not found');
  const user = requireAuth(req, res);
  if (!user) return;

  const q = String(req.query.q || '').trim().slice(0, 80);
  if (q.length < 2) return respondSuccess(res, 200, { data: { q, tooShort: true } });
  const pats = patterns(q);
  const pool = getPool();
  const me = user.id;
  const chapter = user.chapterId || null;

  const connected = (col) => `EXISTS (SELECT 1 FROM connections c WHERE c.status = 'accepted'
      AND ((c.requester_id = $2 AND c.recipient_id = ${col}) OR (c.requester_id = ${col} AND c.recipient_id = $2)))`;
  const canSuspend = await hasColumns(pool, 'users', ['suspended_at']);
  const hasInterests = await hasColumns(pool, 'profiles', ['interests']);
  const priv = await privacy.ready(pool);

  const data = { q };

  data.people = await section(async () => {
    const text = `concat_ws(' ', u.first_name, u.last_name, p.department, p.what_building, p.looking_for,
                   array_to_string(p.skills, ' ')${hasInterests ? ", array_to_string(p.interests, ' ')" : ''})`;
    const r = await pool.query(
      `SELECT u.id, u.first_name, u.last_name, u.role, p.department, p.profile_image_url, p.what_building
              ${hasInterests ? ', p.interests' : ''}
       FROM users u LEFT JOIN profiles p ON p.user_id = u.id
       WHERE u.id <> $2 ${canSuspend ? 'AND u.suspended_at IS NULL' : ''}
         AND (u.chapter_id = $3::uuid OR ${connected('u.id')})
         ${priv ? privacy.notBlockedSql('$2', 'u.id') + ' ' + privacy.visibleSql('u.id', connected('u.id')) : ''}
         AND ${text} ILIKE ALL($1::text[])
       ORDER BY (concat_ws(' ', u.first_name, u.last_name) ILIKE ALL($1::text[])) DESC, u.first_name ASC
       LIMIT ${PER_TYPE}`,
      [pats, me, chapter]
    );
    return r.rows;
  });

  data.projects = await section(async () => {
    const r = await pool.query(
      `SELECT pr.id, pr.name, pr.summary, pr.stage, pr.image_url, o.first_name AS owner_first, o.last_name AS owner_last
       FROM projects pr JOIN users o ON o.id = pr.owner_id
       WHERE pr.hidden_at IS NULL ${canSuspend ? 'AND o.suspended_at IS NULL' : ''}
         AND (o.id = $2 OR o.chapter_id = $3::uuid OR ${connected('o.id')})
         ${priv ? privacy.notBlockedSql('$2', 'o.id') + ' ' + privacy.visibleSql('o.id', '(o.id = $2 OR ' + connected('o.id') + ')') : ''}
         AND concat_ws(' ', pr.name, pr.summary, pr.problem, pr.building) ILIKE ALL($1::text[])
       ORDER BY (pr.name ILIKE ALL($1::text[])) DESC, pr.updated_at DESC
       LIMIT ${PER_TYPE}`,
      [pats, me, chapter]
    );
    return r.rows;
  });

  data.rooms = await section(async () => {
    const r = await pool.query(
      `SELECT id, name, description FROM forum_rooms
       WHERE archived = FALSE AND (chapter_id IS NULL OR chapter_id = $2::uuid)
         AND concat_ws(' ', name, description) ILIKE ALL($1::text[])
       ORDER BY (name ILIKE ALL($1::text[])) DESC, name ASC LIMIT ${PER_TYPE}`,
      [pats, chapter]
    );
    return r.rows;
  });

  data.problems = await section(async () => {
    const r = await pool.query(
      `SELECT id, title, sector, organisation FROM problems
       WHERE archived = FALSE AND (chapter_id IS NULL OR chapter_id = $2::uuid)
         AND concat_ws(' ', title, description, affected, organisation, sector) ILIKE ALL($1::text[])
       ORDER BY (title ILIKE ALL($1::text[])) DESC, created_at ASC LIMIT ${PER_TYPE}`,
      [pats, chapter]
    );
    return r.rows;
  });

  data.opportunities = await section(async () => {
    if (!chapter) return [];
    const r = await pool.query(
      `SELECT id, title, kind, organisation, deadline FROM opportunities
       WHERE chapter_id = $2::uuid AND status = 'published' AND (deadline IS NULL OR deadline >= CURRENT_DATE)
         AND concat_ws(' ', title, organisation, description, location, kind) ILIKE ALL($1::text[])
       ORDER BY (title ILIKE ALL($1::text[])) DESC, deadline ASC NULLS LAST LIMIT ${PER_TYPE}`,
      [pats, chapter]
    );
    return r.rows;
  });

  return respondSuccess(res, 200, { data });
}

module.exports = { handle };
