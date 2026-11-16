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

      // Leave any other Club/Cohort, keeping the history.
      await client.query(
        `UPDATE memberships SET status = 'withdrawn', decided_at = CURRENT_TIMESTAMP
         WHERE user_id = $1 AND status IN ('admitted', 'graduated') AND ($2::uuid IS NULL OR cohort_id <> $2::uuid)`,
        [u.id, targetCohortId]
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
