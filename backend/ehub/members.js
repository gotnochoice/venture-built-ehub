const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireRole, canActOnChapter } = require('./access');
const { hasColumns } = require('./schemaCheck');
const { getOrCreateClubCohort } = require('./memberships');

// GET /api/v1/members?chapterId=...&search=&department=
//
// Admin roster: every signup in a chapter (Club and Cohort members
// alike) with department/level and join date, for the department
// outreach tracker (target: 20 departments) and general member ops.
// CSV export happens client-side from this same data - no separate
// export endpoint needed.
async function handle(req, res) {
  const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
  if (!admin) return;

  if (req.method === 'POST') return moveMembers(req, res, admin);
  if (req.method !== 'GET') return respondError(res, 404, 'Not found');

  const { chapterId, search, department } = req.query;
  if (!chapterId) return respondError(res, 400, 'chapterId is required');
  if (!canActOnChapter(admin, chapterId)) {
    return respondError(res, 403, 'You can only view members in your own chapter');
  }

  const pool = getPool();

  // GET ?emails=1 - the email list: everyone in a chapter who matches the filters (pathway, cohort, department, level,
  // school, joined dates, how recently active, verified). Admins are never included. The page copies or downloads the result.
  if (req.query.emails) {
    const q = req.query;
    const hasUser = await hasColumns(pool, 'users', ['last_seen_at', 'suspended_at', 'email_verified_at']);
    const hasSchool = await hasColumns(pool, 'profiles', ['school']);
    const hasLast = await hasColumns(pool, 'users', ['last_seen_at']);
    const hasSusp = await hasColumns(pool, 'users', ['suspended_at']);
    const hasVer = await hasColumns(pool, 'users', ['email_verified_at']);
    void hasUser;
    const params = [chapterId];
    let where = `u.chapter_id = $1 AND u.role IN ('member','community_member','club_member','cohort_member')`;
    if (['community_member', 'club_member', 'cohort_member'].includes(q.pathway)) {
      if (q.pathway === 'community_member') where += ` AND u.role IN ('community_member','member')`;
      else { params.push(q.pathway); where += ` AND u.role = $${params.length}`; }
    }
    if (q.cohortId) {
      params.push(q.cohortId);
      where += ` AND EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = u.id AND m.cohort_id = $${params.length} AND m.status IN ('admitted','graduated'))`;
    }
    if (q.department) { params.push(`%${q.department}%`); where += ` AND p.department ILIKE $${params.length}`; }
    if (q.yearLevel) { params.push(q.yearLevel); where += ` AND p.year_level = $${params.length}`; }
    if (q.school && hasSchool) { params.push(`%${q.school}%`); where += ` AND p.school ILIKE $${params.length}`; }
    if (/^\d{4}-\d{2}-\d{2}$/.test(q.joinedFrom || '')) { params.push(q.joinedFrom); where += ` AND u.created_at >= $${params.length}::date`; }
    if (/^\d{4}-\d{2}-\d{2}$/.test(q.joinedTo || '')) { params.push(q.joinedTo); where += ` AND u.created_at < ($${params.length}::date + 1)`; }
    if (hasLast) {
      if (q.activity === 'active7') where += ` AND u.last_seen_at >= now() - interval '7 days'`;
      else if (q.activity === 'active30') where += ` AND u.last_seen_at >= now() - interval '30 days'`;
      else if (q.activity === 'quiet30') where += ` AND (u.last_seen_at IS NULL OR u.last_seen_at < now() - interval '30 days')`;
      else if (q.activity === 'never') where += ` AND u.last_seen_at IS NULL`;
    }
    if (hasVer) {
      if (q.verified === 'yes') where += ' AND u.email_verified_at IS NOT NULL';
      else if (q.verified === 'no') where += ' AND u.email_verified_at IS NULL';
    }
    if (hasSusp && q.includeSuspended !== '1') where += ' AND u.suspended_at IS NULL';
    if (q.search) { params.push(`%${q.search}%`); where += ` AND (u.first_name ILIKE $${params.length} OR u.last_name ILIKE $${params.length} OR u.email ILIKE $${params.length})`; }
    const r = await pool.query(
      `SELECT u.id, u.first_name, u.last_name, u.email, u.role, u.created_at,
              p.department, p.year_level, ${hasSchool ? 'p.school' : 'NULL::text AS school'},
              ${hasLast ? 'u.last_seen_at' : 'NULL::timestamp AS last_seen_at'}
       FROM users u LEFT JOIN profiles p ON p.user_id = u.id
       WHERE ${where} ORDER BY u.first_name, u.last_name LIMIT 20000`, params);
    const seen = new Set();
    const rows = [];
    for (const x of r.rows) {
      const e = String(x.email || '').trim().toLowerCase();
      if (!e || seen.has(e)) continue;
      seen.add(e);
      rows.push({ firstName: x.first_name, lastName: x.last_name, email: e, role: x.role, department: x.department || '', yearLevel: x.year_level || '', school: x.school || '', joined: x.created_at, lastSeen: x.last_seen_at });
    }
    return respondSuccess(res, 200, { data: rows, count: rows.length, activityKnown: hasLast });
  }

  // GET ?withdrawn=1 - everyone who left the Club or a Cohort: when, by whom (themselves or an admin), and any note.
  if (req.query.withdrawn) {
    const hasWd = await hasColumns(pool, 'memberships', ['withdrawn_at', 'withdrawn_by', 'withdrawn_note']);
    const r = await pool.query(
      `SELECT m.id AS membership_id, u.id AS user_id, u.first_name, u.last_name, u.email, u.role AS current_role,
              c.id AS cohort_id, c.name AS cohort_name, c.kind AS cohort_kind,
              ${hasWd ? 'COALESCE(m.withdrawn_at, m.decided_at, m.created_at)' : 'COALESCE(m.decided_at, m.created_at)'} AS withdrawn_at,
              ${hasWd ? 'm.withdrawn_by, m.withdrawn_note, a.first_name AS by_first, a.last_name AS by_last, a.role AS by_role' : 'NULL::uuid AS withdrawn_by, NULL AS withdrawn_note, NULL AS by_first, NULL AS by_last, NULL AS by_role'},
              EXISTS (SELECT 1 FROM memberships x WHERE x.user_id = u.id AND x.status IN ('admitted', 'graduated')) AS in_a_cohort_now
       FROM memberships m
       JOIN users u ON u.id = m.user_id
       JOIN cohorts c ON c.id = m.cohort_id
       ${hasWd ? 'LEFT JOIN users a ON a.id = m.withdrawn_by' : ''}
       WHERE m.status = 'withdrawn' AND c.chapter_id = $1
       ORDER BY 10 DESC NULLS LAST LIMIT 500`, [chapterId]);
    const data = r.rows.map(x => ({
      membershipId: x.membership_id, userId: x.user_id, firstName: x.first_name, lastName: x.last_name, email: x.email, currentRole: x.current_role,
      cohortId: x.cohort_id, cohortName: x.cohort_name, cohortKind: x.cohort_kind, withdrawnAt: x.withdrawn_at,
      // themselves / admin / unknown (happened before this was recorded)
      by: !x.withdrawn_by ? 'unknown' : (x.withdrawn_by === x.user_id ? 'self' : 'admin'),
      byName: x.withdrawn_by && x.withdrawn_by !== x.user_id ? [x.by_first, x.by_last].filter(Boolean).join(' ') : null,
      note: x.withdrawn_note || null, canAddBack: !x.in_a_cohort_now,
    }));
    return respondSuccess(res, 200, { data, tracked: hasWd });
  }

  let sql = `
    SELECT u.id, u.first_name, u.last_name, u.email, u.role, u.created_at,
           p.department, p.year_level
    FROM users u
    LEFT JOIN profiles p ON p.user_id = u.id
    WHERE u.chapter_id = $1
  `;
  const params = [chapterId];

  if (search) {
    params.push(`%${search}%`);
    sql += ` AND (u.first_name ILIKE $${params.length} OR u.last_name ILIKE $${params.length} OR u.email ILIKE $${params.length})`;
  }
  if (department) {
    params.push(department);
    sql += ` AND p.department = $${params.length}`;
  }

  sql += ' ORDER BY u.created_at DESC';
  const result = await pool.query(sql, params);
  return respondSuccess(res, 200, { data: result.rows });
}


// POST /api/v1/members {action:'merge-community', chapterId, dryRun?:true}
//
// Admin: moves EVERY Community member of a chapter into the Club (the Club is the one open track). Keeps profiles,
// connections and messages. Works in batches of up to MERGE_BATCH people: send the same request again until `remaining`
// is 0. With dryRun it only counts. Moved people:
//   * get an admitted membership on the chapter's Club Track and the club_member role;
//   * are let past the Club checklist (a light start: just the profile and the first lessons);
//   * start hidden on the Club leaderboard (they can switch themselves on);
//   * are written to community_merge_log, so the move can be undone (database/one-off/undo_community_merge.sql).
// Suspended accounts and admins are left alone. Safe to run again: it only picks people still in the Community.
const MERGE_BATCH = 400;
async function mergeCommunity(req, res, admin) {
  const body = req.body || {};
  if (!body.chapterId) return respondError(res, 400, 'Pick a chapter.');
  if (!canActOnChapter(admin, body.chapterId)) return respondError(res, 403, 'You can only do this for your own chapter.');
  const pool = getPool();
  const hasSusp = await hasColumns(pool, 'users', ['suspended_at']);
  const hasLog = await hasColumns(pool, 'community_merge_log', ['user_id', 'previous_role', 'made_membership']);
  const hasOpt = await hasColumns(pool, 'leaderboard_optin', ['user_id', 'opted_in']);
  const hasOb = await hasColumns(pool, 'cohort_onboarding', ['user_id', 'cohort_id', 'waived_at']);
  const where = `chapter_id = $1 AND role IN ('member', 'community_member')${hasSusp ? ' AND suspended_at IS NULL' : ''}`;
  const total = (await pool.query(`SELECT COUNT(*)::int AS n FROM users WHERE ${where}`, [body.chapterId])).rows[0].n;
  if (body.dryRun) return respondSuccess(res, 200, { dryRun: true, remaining: total, ready: hasLog && hasOpt });
  // The undo log and the opt-in table must exist first, otherwise the move could not be undone.
  if (!hasLog || !hasOpt) return respondError(res, 503, 'The merge is not switched on yet. Go to Home, Setup check, "Fix it for me", then try again.');
  if (total === 0) return respondSuccess(res, 200, { moved: 0, remaining: 0 });

  const clubId = await getOrCreateClubCohort(pool, body.chapterId);
  const client = await pool.connect();
  let moved = 0;
  try {
    await client.query('BEGIN');
    const ids = (await client.query(`SELECT id FROM users WHERE ${where} ORDER BY created_at LIMIT ${MERGE_BATCH}`, [body.chapterId])).rows.map(r => r.id);
    if (ids.length) {
      // Who already has a Club row (so the undo knows whether the merge created it).
      await client.query(
        `INSERT INTO community_merge_log (user_id, chapter_id, previous_role, made_membership, moved_by)
         SELECT u.id, u.chapter_id, u.role, NOT EXISTS (SELECT 1 FROM memberships m WHERE m.cohort_id = $2 AND m.user_id = u.id), $3
           FROM users u WHERE u.id = ANY($1::uuid[])
         ON CONFLICT (user_id) DO UPDATE SET previous_role = EXCLUDED.previous_role, made_membership = EXCLUDED.made_membership, moved_by = EXCLUDED.moved_by, moved_at = CURRENT_TIMESTAMP`,
        [ids, clubId, admin.id]);
      await client.query(
        `INSERT INTO memberships (id, cohort_id, user_id, status, decided_at)
         SELECT gen_random_uuid(), $2, x, 'admitted', CURRENT_TIMESTAMP FROM unnest($1::uuid[]) AS x
         ON CONFLICT (cohort_id, user_id) DO UPDATE SET status = 'admitted', decided_at = CURRENT_TIMESTAMP`,
        [ids, clubId]);
      if (hasOb) {
        await client.query(
          `INSERT INTO cohort_onboarding (user_id, cohort_id, waived_at, waived_by)
           SELECT x, $2, CURRENT_TIMESTAMP, $3 FROM unnest($1::uuid[]) AS x
           ON CONFLICT (user_id, cohort_id) DO UPDATE SET waived_at = COALESCE(cohort_onboarding.waived_at, CURRENT_TIMESTAMP)`,
          [ids, clubId, admin.id]);
      }
      await client.query(
        `INSERT INTO leaderboard_optin (user_id, opted_in) SELECT x, false FROM unnest($1::uuid[]) AS x ON CONFLICT (user_id) DO NOTHING`, [ids]);
      const upd = await client.query(`UPDATE users SET role = 'club_member' WHERE id = ANY($1::uuid[]) AND role IN ('member', 'community_member')`, [ids]);
      moved = upd.rowCount;
    }
    await client.query('COMMIT');
  } catch (e) {
    try { await client.query('ROLLBACK'); } catch (e2) { /* nothing open */ }
    throw e;
  } finally { client.release(); }
  const remaining = (await pool.query(`SELECT COUNT(*)::int AS n FROM users WHERE ${where}`, [body.chapterId])).rows[0].n;
  return respondSuccess(res, 200, { moved, remaining });
}

// POST /api/v1/members {action:'move', userIds:[...], to:'community'|'club'|'cohort', cohortId?}
//
// Admin: move members between pathways (Community, Club, Cohort), one or many at once.
// - Admins are never moved. A chapter admin can only move people in their own chapter.
// - 'cohort' needs a Cohort (kind 'program') from the member's own chapter; 'club' uses the
//   chapter's standing Club Track (created if missing); 'community' removes access to both.
// - Old Club/Cohort memberships are marked 'withdrawn' (kept as history, never deleted). The person is also taken off
//   the old cohort's email list. Their saved checklist answers are kept (hidden) unless {purgeAnswers:true} is sent.
// - The member's saved login still carries the old role, so the hub refreshes it on their next
//   visit (see GET /api/v1/profile?session=1).
const ROLE_FOR = { community: 'community_member', club: 'club_member', cohort: 'cohort_member' };
const MOVABLE_FROM = ['member', 'community_member', 'club_member', 'cohort_member'];
const MAX_MOVE = 200;

async function moveMembers(req, res, admin) {
  const body = req.body || {};
  if (body.action === 'merge-community') return mergeCommunity(req, res, admin);
  if (body.action !== 'move') return respondError(res, 404, 'Not found');
  const to = body.to;
  if (!ROLE_FOR[to]) return respondError(res, 400, 'Choose where to move them: Community, Club or Cohort.');
  const ids = Array.isArray(body.userIds) ? [...new Set(body.userIds.filter(x => typeof x === 'string'))] : [];
  if (!ids.length) return respondError(res, 400, 'Pick at least one member.');
  if (ids.length > MAX_MOVE) return respondError(res, 400, `Move up to ${MAX_MOVE} members at a time.`);

  const pool = getPool();
  let cohort = null;
  if (to === 'cohort') {
    if (!body.cohortId) return respondError(res, 400, 'Pick which Cohort to move them into.');
    const c = await pool.query('SELECT id, chapter_id, kind, name FROM cohorts WHERE id = $1', [body.cohortId]);
    cohort = c.rows[0];
    if (!cohort || cohort.kind !== 'program') return respondError(res, 404, 'That Cohort was not found.');
    if (!canActOnChapter(admin, cohort.chapter_id)) return respondError(res, 403, 'You can only use Cohorts in your own chapter.');
  }

  // These tables arrive with later SQL files, so only touch them if they are there (a missing table inside a transaction would undo everything).
  const hasInvites = await hasColumns(pool, 'cohort_invites', ['cohort_id', 'email', 'claimed_user_id']);
  const hasChecklist = await hasColumns(pool, 'cohort_onboarding', ['user_id', 'cohort_id']);
  const purge = body.purgeAnswers === true;
  const hasWd = await hasColumns(pool, 'memberships', ['withdrawn_at', 'withdrawn_by', 'withdrawn_note']);
  const note = typeof body.note === 'string' && body.note.trim() ? body.note.trim().slice(0, 300) : null;

  const moved = [];
  const skipped = [];
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const id of ids) {
      const u = (await client.query('SELECT id, role, chapter_id FROM users WHERE id = $1', [id])).rows[0];
      if (!u) { skipped.push({ id, reason: 'not found' }); continue; }
      if (!MOVABLE_FROM.includes(u.role)) { skipped.push({ id, reason: 'admin accounts are not moved' }); continue; }
      if (!u.chapter_id || !canActOnChapter(admin, u.chapter_id)) { skipped.push({ id, reason: 'not in your chapter' }); continue; }
      if (cohort && cohort.chapter_id !== u.chapter_id) { skipped.push({ id, reason: 'different chapter from that Cohort' }); continue; }

      let targetCohortId = null;
      if (to === 'cohort') targetCohortId = cohort.id;
      else if (to === 'club') targetCohortId = await getOrCreateClubCohort(client, u.chapter_id);

      // Which cohorts are they leaving? (Used below to clean the old cohort's lists.)
      const leaving = (await client.query(
        `SELECT cohort_id FROM memberships WHERE user_id = $1 AND status IN ('admitted', 'graduated') AND ($2::uuid IS NULL OR cohort_id <> $2::uuid)`,
        [u.id, targetCohortId])).rows.map(r => r.cohort_id);

      // Leave any other Club/Cohort, keeping the history (and, once withdrawn_v1.sql has run, who moved them and why).
      await client.query(
        `UPDATE memberships SET status = 'withdrawn', decided_at = CURRENT_TIMESTAMP${hasWd ? ', withdrawn_at = CURRENT_TIMESTAMP, withdrawn_by = $3, withdrawn_note = $4' : ''}
         WHERE user_id = $1 AND status IN ('admitted', 'graduated') AND ($2::uuid IS NULL OR cohort_id <> $2::uuid)`,
        hasWd ? [u.id, targetCohortId, admin.id, note] : [u.id, targetCohortId]
      );
      if (targetCohortId) {
        await client.query(
          `INSERT INTO memberships (cohort_id, user_id, status, decided_at) VALUES ($1, $2, 'admitted', CURRENT_TIMESTAMP)
           ON CONFLICT (cohort_id, user_id) DO UPDATE SET status = 'admitted', decided_at = CURRENT_TIMESTAMP`,
          [targetCohortId, u.id]
        );
      }
      // Off the old cohort's email list, so they no longer show as joined and are never re-admitted from it.
      if (leaving.length && hasInvites) {
        await client.query(
          `DELETE FROM cohort_invites WHERE cohort_id = ANY($1::uuid[]) AND (claimed_user_id = $2 OR lower(email) = (SELECT lower(email) FROM users WHERE id = $2))`, [leaving, u.id]);
      }
      // Their saved checklist answers: kept (hidden) so they can be added back, unless the admin chose to delete them.
      if (purge && leaving.length && hasChecklist) {
        await client.query('DELETE FROM cohort_onboarding WHERE user_id = $1 AND cohort_id = ANY($2::uuid[])', [u.id, leaving]);
      }
      await client.query('UPDATE users SET role = $1 WHERE id = $2', [ROLE_FOR[to], u.id]);
      moved.push(u.id);
    }
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('[members/move]', e);
    return respondError(res, 500, 'Could not move them. Nothing was changed.');
  } finally {
    client.release();
  }
  return respondSuccess(res, 200, { moved, skipped, to });
}

module.exports = { handle };
