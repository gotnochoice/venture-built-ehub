const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');
const { hasColumns } = require('./schemaCheck');
const privacy = require('./privacy');

// GET /api/v1/badges?announcements=<ts>&opportunities=<ts>&problems=<ts>
//
// The numbers behind the little count bubbles on the sidebar (like WhatsApp):
//   messages      unread direct messages
//   community     unread Community posts across rooms (each room counts up to 99)
//   directory     co-builder requests waiting for an answer
//   announcements / opportunities / problems
//                 items posted since the member last opened that page. The page
//                 sends back the `now` it was given last time; with no value yet
//                 the count is 0, so nobody opens the hub to a wall of "new".
// `now` is the database clock, so the browser's clock never matters.
// Counts only, so this is cheap enough to ask every few seconds.

const COHORT_TIER_ROLES = ['club_member', 'cohort_member', 'chapter_admin', 'super_admin'];
const TS_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?$/;

async function count(fn) {
  try { return await fn(); }
  catch (e) {
    if (e && (e.code === '42P01' || e.code === '42703')) return 0;   // that feature isn't switched on yet
    throw e;
  }
}

async function handle(req, res) {
  if (req.method !== 'GET') return respondError(res, 404, 'Not found');
  const user = requireAuth(req, res);
  if (!user) return;
  const pool = getPool();
  const me = user.id;
  const chapter = user.chapterId || null;
  const since = (k) => (TS_RE.test(String(req.query[k] || '')) ? req.query[k] : null);

  const nowRow = await pool.query(`SELECT to_char(LOCALTIMESTAMP, 'YYYY-MM-DD"T"HH24:MI:SS.US') AS now`);
  const out = { now: nowRow.rows[0].now };

  out.messages = await count(async () => {
    if (!(await hasColumns(pool, 'messages', ['read_at']))) return 0;
    const r = await pool.query('SELECT COUNT(*)::int AS n FROM messages WHERE recipient_id = $1 AND read_at IS NULL', [me]);
    return r.rows[0].n;
  });

  out.directory = await count(async () => {
    const r = await pool.query(`SELECT COUNT(*)::int AS n FROM connections WHERE recipient_id = $1 AND status = 'pending'`, [me]);
    return r.rows[0].n;
  });

  out.community = await count(async () => {
    const hideBlocked = await privacy.ready(pool);
    const r = await pool.query(
      `SELECT COALESCE(SUM(x.n), 0)::int AS n FROM (
         SELECT (SELECT COUNT(*) FROM (
                   SELECT 1 FROM forum_messages m
                   WHERE m.room_id = r.id AND m.deleted_at IS NULL AND m.sender_id <> $1
                     AND m.created_at > COALESCE(fr.last_read_at, NOW() - INTERVAL '1 day')
                     ${hideBlocked ? privacy.notBlockedSql('$1', 'm.sender_id') : ''}
                   LIMIT 99) c) AS n
         FROM forum_rooms r
         LEFT JOIN forum_reads fr ON fr.room_id = r.id AND fr.user_id = $1
         WHERE r.archived = FALSE AND (r.chapter_id IS NULL OR r.chapter_id = $2::uuid)
       ) x`,
      [me, chapter]
    );
    return r.rows[0].n;
  });

  out.announcements = await count(async () => {
    const s = since('announcements');
    if (!s || !chapter) return 0;
    const audiences = COHORT_TIER_ROLES.includes(user.role) ? ['all', 'cohort'] : ['all'];
    const r = await pool.query(
      `SELECT COUNT(*)::int AS n FROM announcements
       WHERE chapter_id = $1 AND audience = ANY($2) AND created_at > $3::timestamp AND author_id <> $4`,
      [chapter, audiences, s, me]
    );
    return r.rows[0].n;
  });

  out.opportunities = await count(async () => {
    const s = since('opportunities');
    if (!s || !chapter) return 0;
    const r = await pool.query(
      `SELECT COUNT(*)::int AS n FROM opportunities
       WHERE chapter_id = $1 AND status = 'published' AND (deadline IS NULL OR deadline >= CURRENT_DATE)
         AND created_at > $2::timestamp AND posted_by IS DISTINCT FROM $3`,
      [chapter, s, me]
    );
    return r.rows[0].n;
  });

  out.problems = await count(async () => {
    const s = since('problems');
    if (!s) return 0;
    const r = await pool.query(
      `SELECT COUNT(*)::int AS n FROM problems
       WHERE archived = FALSE AND (chapter_id IS NULL OR chapter_id = $1::uuid)
         AND created_at > $2::timestamp AND posted_by IS DISTINCT FROM $3`,
      [chapter, s, me]
    );
    return r.rows[0].n;
  });

  return respondSuccess(res, 200, { data: out });
}

module.exports = { handle };
