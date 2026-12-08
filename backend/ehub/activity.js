const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireRole, canActOnChapter } = require('./access');

// GET /api/v1/activity?chapterId=<id|all>&group=all|people|learning|community|posts|safety&before=<iso>&limit=60
//
// Admin-only timeline of what is happening in the hub, newest first, across
// sign-ups, applications, learning, check-ins, connections, projects, Community
// room posts, problems, opportunities, announcements, reports and moderation.
//
// What is deliberately NOT here: the content of private direct messages, the
// text of My Journey entries and assignment write-ups. Community rooms are open
// to everyone in them, so their posts are shown (this is how admins moderate).
// A chapter admin sees their own chapter; a super admin can pick one or "all".
// Sources whose tables don't exist yet are simply skipped.

const GROUPS = {
  people:    ['signup', 'application', 'connection', 'withdrawal'],
  learning:  ['learn', 'journey', 'checkin'],
  community: ['room_post', 'project', 'problem_interest'],
  posts:     ['opportunity', 'problem_post', 'announcement'],
  safety:    ['report', 'moderation'],
};
const MEMBERS = `('community_member', 'club_member', 'cohort_member')`;

// timestamps are stored without a zone; send them out as proper UTC instants
const TS = (c) => `to_char((${c} AT TIME ZONE current_setting('TimeZone')) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
const BEFORE = (c) => `($3::timestamptz IS NULL OR ${c} < ($3::timestamptz AT TIME ZONE current_setting('TimeZone')))`;
const NAME = (a) => `${a}.first_name AS actor_first, ${a}.last_name AS actor_last, ${a}.role AS actor_role, ${a}.id AS actor_id`;

// kind -> SQL returning: kind, at, actor_*, detail, extra, ref
const SOURCES = {
  signup: `SELECT 'signup' AS kind, ${TS('u.created_at')} AS at, ${NAME('u')}, u.role AS detail, NULL AS extra, u.id AS ref
           FROM users u WHERE u.role IN ${MEMBERS} AND ($1::uuid IS NULL OR u.chapter_id = $1::uuid) AND ${BEFORE('u.created_at')}
           ORDER BY u.created_at DESC LIMIT $2::int`,
  application: `SELECT 'application', ${TS('m.created_at')}, u.first_name, u.last_name, u.role, u.id, c.name || ' · ' || m.status, NULL, m.id
           FROM memberships m JOIN users u ON u.id = m.user_id JOIN cohorts c ON c.id = m.cohort_id
           WHERE ($1::uuid IS NULL OR u.chapter_id = $1::uuid) AND ${BEFORE('m.created_at')} ORDER BY m.created_at DESC LIMIT $2::int`,
  connection: `SELECT 'connection', ${TS('c.created_at')}, u.first_name, u.last_name, u.role, u.id, c.status, o.first_name || ' ' || COALESCE(o.last_name, ''), c.id
           FROM connections c JOIN users u ON u.id = c.requester_id JOIN users o ON o.id = c.recipient_id
           WHERE ($1::uuid IS NULL OR u.chapter_id = $1::uuid) AND ${BEFORE('c.created_at')} ORDER BY c.created_at DESC LIMIT $2::int`,
  withdrawal: `SELECT 'withdrawal', ${TS('m.withdrawn_at')}, u.first_name, u.last_name, u.role, u.id,
                CASE WHEN m.withdrawn_by IS NULL THEN 'unknown' WHEN m.withdrawn_by = m.user_id THEN 'self' ELSE 'admin:' || COALESCE(a.first_name || ' ' || COALESCE(a.last_name, ''), 'an admin') END,
                c.name, m.id
           FROM memberships m JOIN users u ON u.id = m.user_id JOIN cohorts c ON c.id = m.cohort_id LEFT JOIN users a ON a.id = m.withdrawn_by
           WHERE m.status = 'withdrawn' AND m.withdrawn_at IS NOT NULL AND ($1::uuid IS NULL OR u.chapter_id = $1::uuid) AND ${BEFORE('m.withdrawn_at')} ORDER BY m.withdrawn_at DESC LIMIT $2::int`,
  learn: `SELECT 'learn', ${TS('lc.created_at')}, u.first_name, u.last_name, u.role, u.id, lm.title, NULL, lc.id
           FROM learn_completions lc JOIN users u ON u.id = lc.user_id JOIN learn_modules lm ON lm.id = lc.learn_module_id
           WHERE ($1::uuid IS NULL OR u.chapter_id = $1::uuid) AND ${BEFORE('lc.created_at')} ORDER BY lc.created_at DESC LIMIT $2::int`,
  journey: `SELECT 'journey', ${TS('b.created_at')}, u.first_name, u.last_name, u.role, u.id, b.milestone_type, NULL, b.id
           FROM builder_log_entries b JOIN users u ON u.id = b.user_id
           WHERE ($1::uuid IS NULL OR u.chapter_id = $1::uuid) AND ${BEFORE('b.created_at')} ORDER BY b.created_at DESC LIMIT $2::int`,
  checkin: `SELECT 'checkin', ${TS('a.checked_in_at')}, u.first_name, u.last_name, u.role, u.id, s.title, NULL, a.id
           FROM attendance a JOIN users u ON u.id = a.user_id JOIN sessions s ON s.id = a.session_id
           WHERE ($1::uuid IS NULL OR u.chapter_id = $1::uuid) AND ${BEFORE('a.checked_in_at')} ORDER BY a.checked_in_at DESC LIMIT $2::int`,
  project: `SELECT 'project', ${TS('pr.created_at')}, u.first_name, u.last_name, u.role, u.id, pr.name, NULL, pr.id
           FROM projects pr JOIN users u ON u.id = pr.owner_id
           WHERE ($1::uuid IS NULL OR u.chapter_id = $1::uuid) AND ${BEFORE('pr.created_at')} ORDER BY pr.created_at DESC LIMIT $2::int`,
  problem_interest: `SELECT 'problem_interest', ${TS('pi.created_at')}, u.first_name, u.last_name, u.role, u.id, p.title, NULL, p.id
           FROM problem_interests pi JOIN users u ON u.id = pi.user_id JOIN problems p ON p.id = pi.problem_id
           WHERE ($1::uuid IS NULL OR u.chapter_id = $1::uuid) AND ${BEFORE('pi.created_at')} ORDER BY pi.created_at DESC LIMIT $2::int`,
  room_post: `SELECT 'room_post', ${TS('fm.created_at')}, u.first_name, u.last_name, u.role, u.id, LEFT(fm.body, 160), r.name, fm.id
           FROM forum_messages fm JOIN users u ON u.id = fm.sender_id JOIN forum_rooms r ON r.id = fm.room_id
           WHERE fm.deleted_at IS NULL AND ($1::uuid IS NULL OR u.chapter_id = $1::uuid) AND ${BEFORE('fm.created_at')} ORDER BY fm.created_at DESC LIMIT $2::int`,
  opportunity: `SELECT 'opportunity', ${TS('o.created_at')}, u.first_name, u.last_name, u.role, u.id, o.title, o.kind, o.id
           FROM opportunities o LEFT JOIN users u ON u.id = o.posted_by
           WHERE ($1::uuid IS NULL OR o.chapter_id = $1::uuid) AND ${BEFORE('o.created_at')} ORDER BY o.created_at DESC LIMIT $2::int`,
  problem_post: `SELECT 'problem_post', ${TS('p.created_at')}, u.first_name, u.last_name, u.role, u.id, p.title, p.organisation, p.id
           FROM problems p LEFT JOIN users u ON u.id = p.posted_by
           WHERE p.posted_by IS NOT NULL AND ($1::uuid IS NULL OR p.chapter_id = $1::uuid OR p.chapter_id IS NULL) AND ${BEFORE('p.created_at')} ORDER BY p.created_at DESC LIMIT $2::int`,
  announcement: `SELECT 'announcement', ${TS('a.created_at')}, u.first_name, u.last_name, u.role, u.id, a.title, a.audience, a.id
           FROM announcements a JOIN users u ON u.id = a.author_id
           WHERE ($1::uuid IS NULL OR a.chapter_id = $1::uuid) AND ${BEFORE('a.created_at')} ORDER BY a.created_at DESC LIMIT $2::int`,
  report: `SELECT 'report', ${TS('r.created_at')}, rp.first_name, rp.last_name, rp.role, rp.id, r.reason || ' · ' || r.kind || ' · ' || r.status, t.first_name || ' ' || COALESCE(t.last_name, ''), r.id
           FROM reports r JOIN users t ON t.id = r.target_user_id LEFT JOIN users rp ON rp.id = r.reporter_id
           WHERE ($1::uuid IS NULL OR r.chapter_id = $1::uuid) AND ${BEFORE('r.created_at')} ORDER BY r.created_at DESC LIMIT $2::int`,
  moderation: `SELECT 'moderation', ${TS('ml.created_at')}, a.first_name, a.last_name, a.role, a.id, ml.action, t.first_name || ' ' || COALESCE(t.last_name, ''), ml.id
           FROM moderation_log ml LEFT JOIN users a ON a.id = ml.admin_id LEFT JOIN users t ON t.id = ml.target_user_id
           WHERE ($1::uuid IS NULL OR t.chapter_id = $1::uuid OR a.chapter_id = $1::uuid) AND ${BEFORE('ml.created_at')} ORDER BY ml.created_at DESC LIMIT $2::int`,
};

async function handle(req, res) {
  const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
  if (!admin) return;
  if (req.method !== 'GET') return respondError(res, 404, 'Not found');

  const { chapterId } = req.query;
  let scope = null;
  if (chapterId === 'all') {
    if (admin.role !== 'super_admin') return respondError(res, 403, 'Only a super admin can view every chapter');
  } else {
    if (!chapterId) return respondError(res, 400, 'chapterId is required');
    if (!canActOnChapter(admin, chapterId)) return respondError(res, 403, 'You can only view your own chapter');
    scope = chapterId;
  }
  const limit = Math.min(100, Math.max(10, parseInt(req.query.limit, 10) || 60));
  const before = req.query.before && !isNaN(Date.parse(req.query.before)) ? new Date(req.query.before).toISOString() : null;
  const kinds = GROUPS[req.query.group] || Object.values(GROUPS).flat();

  const pool = getPool();
  const rows = [];
  for (const kind of kinds) {
    try {
      const r = await pool.query({ text: SOURCES[kind], values: [scope, limit, before], rowMode: 'array' });
      for (const x of r.rows) {
        rows.push({
          kind: x[0], at: x[1],
          actor: x[5] ? { id: x[5], name: `${x[2] || ''} ${x[3] || ''}`.trim(), role: x[4] } : null,
          detail: x[6], extra: x[7], ref: x[8],
        });
      }
    } catch (e) {
      if (e && (e.code === '42P01' || e.code === '42703')) continue;   // that feature isn't switched on yet
      throw e;
    }
  }
  rows.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  const page = rows.slice(0, limit);
  return respondSuccess(res, 200, { data: page, more: rows.length > limit, next: page.length ? page[page.length - 1].at : null });
}

module.exports = { handle };
