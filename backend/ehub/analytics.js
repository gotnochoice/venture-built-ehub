const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireRole, canActOnChapter } = require('./access');
const { hasColumns } = require('./schemaCheck');

// GET /api/v1/analytics?chapterId=<id|all>&days=7|30|90   - admin only
//
// Aggregate numbers only: counts and rankings of rooms/problems, never names,
// emails or message text. A chapter admin sees their own chapter; a super admin
// can pick any chapter or "all". Every section degrades to null when its
// tables haven't been created yet, so this works on a partly migrated database.
//
// "Active" here means a member DID something (learned, posted, messaged,
// connected, logged, attended, created a project, showed interest in a problem),
// not just opened the app, so it works without any extra tracking.

const WEEKS = 8;

// Where a member's actions are recorded: table, who did it, when.
const SOURCES = [
  { t: 'learn_completions',  u: 'user_id',      ts: 'created_at' },
  { t: 'builder_log_entries', u: 'user_id',     ts: 'created_at' },
  { t: 'attendance',         u: 'user_id',      ts: 'checked_in_at' },
  { t: 'messages',           u: 'sender_id',    ts: 'created_at' },
  { t: 'forum_messages',     u: 'sender_id',    ts: 'created_at' },
  { t: 'connections',        u: 'requester_id', ts: 'created_at' },
  { t: 'projects',           u: 'owner_id',     ts: 'created_at' },
  { t: 'problem_interests',  u: 'user_id',      ts: 'created_at' },
];

// Run one section; a missing table/column just leaves it out.
async function section(fn) {
  try { return await fn(); }
  catch (e) {
    if (e && (e.code === '42P01' || e.code === '42703')) return null;
    throw e;
  }
}

async function handle(req, res) {
  const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
  if (!admin) return;
  // POST {action:'apply-setup'} - switch on whatever the setup check says is missing (super admin only).
  if (req.method === 'POST' && (req.body || {}).action === 'apply-setup') {
    if (admin.role !== 'super_admin') return respondError(res, 403, 'Only a super admin can do this.');
    try { return respondSuccess(res, 200, { data: await require('./schemaHealth').applySetup(getPool()) }); }
    catch (e) { console.error('[apply-setup]', e); return respondError(res, 500, 'Could not apply the setup: ' + String((e && e.message) || e).slice(0, 200)); }
  }
  if (req.method !== 'GET') return respondError(res, 404, 'Not found');

  // GET /api/v1/analytics?health=1 - setup check: is the database missing anything the hub expects?
  if (req.query.health) {
    try { return respondSuccess(res, 200, { data: await require('./schemaHealth').runSetupCheck(getPool()) }); }
    catch (e) { console.error('[setup-check]', e); return respondError(res, 500, 'Could not run the setup check.'); }
  }

  let { chapterId } = req.query;
  const days = [7, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
  let scope = null;                       // null = every chapter
  if (chapterId === 'all') {
    if (admin.role !== 'super_admin') return respondError(res, 403, 'Only a super admin can view every chapter');
  } else {
    if (!chapterId) return respondError(res, 400, 'chapterId is required');
    if (!canActOnChapter(admin, chapterId)) return respondError(res, 403, 'You can only view your own chapter');
    scope = chapterId;
  }

  const pool = getPool();
  // Postgres refuses a parameter the query never mentions, so pass only as many as it uses.
  const q = (sql, params = []) => {
    const used = Math.max(...(sql.match(/\$(\d+)/g) || ['$1']).map(m => Number(m.slice(1))));
    return pool.query(sql, [scope, days, ...params].slice(0, used));
  };
  // $1 = chapter (or null for all), $2 = period in days. `u` is always the member.
  const IN_SCOPE = '($1::uuid IS NULL OR u.chapter_id = $1::uuid)';
  const MEMBERS = `u.role IN ('community_member', 'club_member', 'cohort_member')`;
  const PERIOD = (col) => `${col} >= NOW() - ($2::int * INTERVAL '1 day')`;

  // Only the action sources that exist right now.
  const live = [];
  for (const s of SOURCES) if (await hasColumns(pool, s.t, [s.u, s.ts])) live.push(s);
  const eventsCte = live.length
    ? `events AS (${live.map(s => `SELECT ${s.u} AS user_id, ${s.ts} AS ts FROM ${s.t}`).join(' UNION ALL ')})`
    : null;

  const out = { days, chapter: scope || 'all', generatedAt: new Date().toISOString() };

  out.members = await section(async () => {
    const r = await q(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE ${PERIOD('u.created_at')})::int AS new_now,
              COUNT(*) FILTER (WHERE u.created_at >= NOW() - (2 * $2::int * INTERVAL '1 day')
                                 AND u.created_at <  NOW() - ($2::int * INTERVAL '1 day'))::int AS new_prev,
              COUNT(*) FILTER (WHERE u.role = 'community_member')::int AS community,
              COUNT(*) FILTER (WHERE u.role = 'club_member')::int AS club,
              COUNT(*) FILTER (WHERE u.role = 'cohort_member')::int AS cohort
       FROM users u WHERE ${IN_SCOPE} AND ${MEMBERS}`
    );
    return r.rows[0];
  });

  if (eventsCte) {
    out.activity = await section(async () => {
      const r = await q(
        `WITH ${eventsCte}
         SELECT
           COUNT(DISTINCT e.user_id) FILTER (WHERE e.ts >= NOW() - INTERVAL '7 days')::int AS active_7,
           COUNT(DISTINCT e.user_id) FILTER (WHERE ${PERIOD('e.ts')})::int AS active_period,
           COUNT(*) FILTER (WHERE ${PERIOD('e.ts')})::int AS actions_period
         FROM events e JOIN users u ON u.id = e.user_id WHERE ${IN_SCOPE} AND ${MEMBERS}`
      );
      const total = out.members ? out.members.total : 0;
      return { ...r.rows[0], rate: total ? Math.round((r.rows[0].active_period / total) * 100) : 0 };
    });

    // Of the people who joined in this period, how many have done anything at all?
    out.activation = await section(async () => {
      const r = await q(
        `WITH ${eventsCte}
         SELECT COUNT(*)::int AS joined,
                COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM events e WHERE e.user_id = u.id))::int AS acted
         FROM users u WHERE ${IN_SCOPE} AND ${MEMBERS} AND ${PERIOD('u.created_at')}`
      );
      const { joined, acted } = r.rows[0];
      return { joined, acted, rate: joined ? Math.round((acted / joined) * 100) : null };
    });

    // Members who joined over 30 days ago and have done nothing in the last 30.
    out.dormant = await section(async () => {
      const r = await q(
        `WITH ${eventsCte}
         SELECT COUNT(*)::int AS n FROM users u
         WHERE ${IN_SCOPE} AND ${MEMBERS} AND u.created_at < NOW() - INTERVAL '30 days'
           AND NOT EXISTS (SELECT 1 FROM events e WHERE e.user_id = u.id AND e.ts >= NOW() - INTERVAL '30 days')`
      );
      return r.rows[0].n;
    });

    // Per week for the last 8 weeks: new members, and members who did something.
    out.weekly = await section(async () => {
      const r = await q(
        `WITH ${eventsCte},
         weeks AS (SELECT generate_series(date_trunc('week', NOW()) - (${WEEKS - 1} * INTERVAL '1 week'), date_trunc('week', NOW()), INTERVAL '1 week') AS w),
         joined AS (SELECT date_trunc('week', u.created_at) AS w, COUNT(*)::int AS n FROM users u
                    WHERE ${IN_SCOPE} AND ${MEMBERS} AND u.created_at >= date_trunc('week', NOW()) - (${WEEKS - 1} * INTERVAL '1 week') GROUP BY 1),
         doers AS (SELECT date_trunc('week', e.ts) AS w, COUNT(DISTINCT e.user_id)::int AS n FROM events e JOIN users u ON u.id = e.user_id
                   WHERE ${IN_SCOPE} AND ${MEMBERS} AND e.ts >= date_trunc('week', NOW()) - (${WEEKS - 1} * INTERVAL '1 week') GROUP BY 1)
         SELECT to_char(weeks.w, 'YYYY-MM-DD') AS week, COALESCE(joined.n, 0) AS joined, COALESCE(doers.n, 0) AS active
         FROM weeks LEFT JOIN joined ON joined.w = weeks.w LEFT JOIN doers ON doers.w = weeks.w ORDER BY weeks.w`
      );
      return r.rows;
    });
  }

  out.profiles = await section(async () => {
    const hasInterests = await hasColumns(pool, 'profiles', ['interests']);
    const r = await q(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE p.bio IS NOT NULL AND btrim(p.bio) <> '')::int AS bio,
              COUNT(*) FILTER (WHERE p.profile_image_url IS NOT NULL)::int AS photo
              ${hasInterests ? ", COUNT(*) FILTER (WHERE COALESCE(array_length(p.interests, 1), 0) > 0)::int AS interests" : ''}
       FROM users u LEFT JOIN profiles p ON p.user_id = u.id WHERE ${IN_SCOPE} AND ${MEMBERS}`
    );
    return r.rows[0];
  });

  out.learning = await section(async () => {
    const r = await q(
      `SELECT COUNT(*)::int AS completions, COUNT(DISTINCT lc.user_id)::int AS learners
       FROM learn_completions lc JOIN users u ON u.id = lc.user_id WHERE ${IN_SCOPE} AND ${PERIOD('lc.created_at')}`
    );
    return r.rows[0];
  });

  out.journey = await section(async () => {
    const r = await q(
      `SELECT COUNT(*)::int AS entries, COUNT(DISTINCT b.user_id)::int AS members
       FROM builder_log_entries b JOIN users u ON u.id = b.user_id WHERE ${IN_SCOPE} AND ${PERIOD('b.created_at')}`
    );
    return r.rows[0];
  });

  out.sessions = await section(async () => {
    const r = await q(
      `SELECT COUNT(*)::int AS checkins, COUNT(DISTINCT a.user_id)::int AS members
       FROM attendance a JOIN users u ON u.id = a.user_id WHERE ${IN_SCOPE} AND ${PERIOD('a.checked_in_at')}`
    );
    return r.rows[0];
  });

  out.connections = await section(async () => {
    const r = await q(
      `SELECT COUNT(*)::int AS requests, COUNT(*) FILTER (WHERE c.status = 'accepted')::int AS accepted
       FROM connections c JOIN users u ON u.id = c.requester_id WHERE ${IN_SCOPE} AND ${PERIOD('c.created_at')}`
    );
    const dm = await q(
      `SELECT COUNT(*)::int AS sent, COUNT(DISTINCT m.sender_id)::int AS senders
       FROM messages m JOIN users u ON u.id = m.sender_id WHERE m.recipient_id IS NOT NULL AND ${IN_SCOPE} AND ${PERIOD('m.created_at')}`
    );
    return { ...r.rows[0], dms: dm.rows[0].sent, dm_senders: dm.rows[0].senders };
  });

  out.community = await section(async () => {
    const r = await q(
      `SELECT COUNT(*)::int AS posts, COUNT(DISTINCT fm.sender_id)::int AS posters
       FROM forum_messages fm JOIN users u ON u.id = fm.sender_id
       WHERE fm.deleted_at IS NULL AND ${IN_SCOPE} AND ${PERIOD('fm.created_at')}`
    );
    const rooms = await q(
      `SELECT r.name, COUNT(*)::int AS posts, COUNT(DISTINCT fm.sender_id)::int AS people
       FROM forum_messages fm JOIN forum_rooms r ON r.id = fm.room_id JOIN users u ON u.id = fm.sender_id
       WHERE fm.deleted_at IS NULL AND ${IN_SCOPE} AND ${PERIOD('fm.created_at')}
       GROUP BY r.id, r.name ORDER BY posts DESC LIMIT 5`
    );
    const roomCount = await q(
      `SELECT COUNT(*)::int AS n FROM forum_rooms WHERE archived = FALSE AND ($1::uuid IS NULL OR chapter_id IS NULL OR chapter_id = $1::uuid)`
    );
    return { ...r.rows[0], top_rooms: rooms.rows, rooms: roomCount.rows[0].n };
  });

  out.problems = await section(async () => {
    const r = await q(
      `SELECT COUNT(*)::int AS interests, COUNT(DISTINCT pi.user_id)::int AS members
       FROM problem_interests pi JOIN users u ON u.id = pi.user_id WHERE ${IN_SCOPE} AND ${PERIOD('pi.created_at')}`
    );
    const top = await q(
      `SELECT p.title, p.sector, COUNT(*)::int AS interested
       FROM problem_interests pi JOIN problems p ON p.id = pi.problem_id JOIN users u ON u.id = pi.user_id
       WHERE ${IN_SCOPE} AND p.archived = FALSE GROUP BY p.id, p.title, p.sector ORDER BY interested DESC, p.title LIMIT 5`
    );
    const live = await q(`SELECT COUNT(*)::int AS n FROM problems WHERE archived = FALSE AND ($1::uuid IS NULL OR chapter_id IS NULL OR chapter_id = $1::uuid)`);
    return { ...r.rows[0], top: top.rows, live: live.rows[0].n };
  });

  out.projects = await section(async () => {
    const linked = await hasColumns(pool, 'projects', ['problem_id']);
    const r = await q(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE ${PERIOD('pr.created_at')})::int AS new_period
              ${linked ? ', COUNT(*) FILTER (WHERE pr.problem_id IS NOT NULL)::int AS linked' : ''}
       FROM projects pr JOIN users u ON u.id = pr.owner_id WHERE ${IN_SCOPE}`
    );
    return r.rows[0];
  });

  out.opportunities = await section(async () => {
    const r = await q(
      `SELECT COUNT(*) FILTER (WHERE status = 'published' AND (deadline IS NULL OR deadline >= CURRENT_DATE))::int AS live,
              COUNT(*) FILTER (WHERE ${PERIOD('created_at')})::int AS posted_period
       FROM opportunities WHERE ($1::uuid IS NULL OR chapter_id = $1::uuid)`
    );
    return r.rows[0];
  });

  out.safety = await section(async () => {
    const r = await q(
      `SELECT (SELECT COUNT(*)::int FROM reports rp WHERE rp.status = 'open' AND ($1::uuid IS NULL OR rp.chapter_id = $1::uuid)) AS open_reports,
              (SELECT COUNT(*)::int FROM users u WHERE u.suspended_at IS NOT NULL AND ${IN_SCOPE}) AS suspended`
    );
    return r.rows[0];
  });

  return respondSuccess(res, 200, { data: out });
}

module.exports = { handle };
