const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { hasColumns } = require('./schemaCheck');
const { randomUUID: uuidv4 } = require('crypto');   // Node's built-in

const DECISION_STATUSES = ['admitted', 'waitlisted', 'declined'];

// Shared with the direct-admit path below: promotes a community member to
// cohort_member and ties them to the cohort's chapter. Never downgrades an
// admin role. 'member' is the legacy default from before community members
// got auto-assigned a chapter at registration; both are handled so nobody
// falls through the cracks.
async function promoteToChapter(pool, userId, chapterId) {
  await pool.query(
    `UPDATE users SET chapter_id = $1,
       role = CASE WHEN role IN ('member', 'community_member', 'club_member') THEN 'cohort_member' ELSE role END
     WHERE id = $2`,
    [chapterId, userId]
  );
  await reconcileTiers(pool, userId);
}

// Someone can apply to both the Club and the Cohort. The Cohort comes first: once a person is in a Cohort they are a
// Cohort member, and their Club membership is kept as history (status 'withdrawn') instead of leaving them on both lists.
async function reconcileTiers(pool, userId) {
  const inCohort = await pool.query(
    `SELECT 1 FROM memberships m JOIN cohorts c ON c.id = m.cohort_id
      WHERE m.user_id = $1 AND m.status IN ('admitted', 'graduated') AND c.kind = 'program' LIMIT 1`, [userId]);
  if (!inCohort.rows[0]) return false;
  await pool.query(
    `UPDATE memberships SET status = 'withdrawn', decided_at = CURRENT_TIMESTAMP
      WHERE user_id = $1 AND status IN ('admitted', 'graduated') AND cohort_id IN (SELECT id FROM cohorts WHERE kind = 'club_track')`, [userId]);
  await pool.query(`UPDATE users SET role = 'cohort_member' WHERE id = $1 AND role IN ('member', 'community_member', 'club_member')`, [userId]);
  return true;
}

// Same idea as promoteToChapter, but for the Club tier - sets role to
// club_member instead of cohort_member, and never downgrades someone
// already admitted into the real Cohort or holding an admin role.
async function promoteToClub(pool, userId, chapterId) {
  await pool.query(
    `UPDATE users SET chapter_id = $1,
       role = CASE WHEN role IN ('member', 'community_member') THEN 'club_member' ELSE role END
     WHERE id = $2`,
    [chapterId, userId]
  );
  await reconcileTiers(pool, userId);   // already in a Cohort? Then the Club membership is not kept
}

// The Club is open to everyone: no application to review. Puts the person on the Club Track as an admitted member and
// makes them a club_member (someone already in a Cohort stays a Cohort member: reconcileTiers keeps that rule).
async function joinClub(pool, userId, chapterId) {
  const clubId = await getOrCreateClubCohort(pool, chapterId);
  const prev = (await pool.query('SELECT id, status FROM memberships WHERE cohort_id = $1 AND user_id = $2', [clubId, userId])).rows[0];
  if (!prev) {
    await pool.query(`INSERT INTO memberships (id, cohort_id, user_id, status, decided_at) VALUES ($1, $2, $3, 'admitted', CURRENT_TIMESTAMP) ON CONFLICT (cohort_id, user_id) DO NOTHING`, [uuidv4(), clubId, userId]);
  } else if (!['admitted', 'graduated'].includes(prev.status)) {
    await pool.query(`UPDATE memberships SET status = 'admitted', decided_at = CURRENT_TIMESTAMP WHERE id = $1`, [prev.id]);
  }
  await promoteToClub(pool, userId, chapterId);
  return { clubId };
}

// Every chapter has exactly one standing "Club Track" cohort (kind =
// 'club_track') - this is what Club members' memberships point at,
// giving Club its own curriculum/weeks/assignments separate from the
// real Cohort, for free, by reusing the same tables. Creates one on
// the fly if a chapter somehow doesn't have it yet (e.g. the chapter
// was created after the migration ran).
async function getOrCreateClubCohort(pool, chapterId) {
  const existing = await pool.query(
    `SELECT id FROM cohorts WHERE chapter_id = $1 AND kind = 'club_track' LIMIT 1`,
    [chapterId]
  );
  if (existing.rows[0]) return existing.rows[0].id;

  const created = await pool.query(
    `INSERT INTO cohorts (chapter_id, name, kind, status) VALUES ($1, 'Club Track', 'club_track', 'running') RETURNING id`,
    [chapterId]
  );
  return created.rows[0].id;
}

// Marketing-site and eHub share one database (venturebuiltclub.com's
// `applications`/`club_applications` tables live alongside this app's
// `users`/`cohorts`/`memberships`), so an application the marketing-site
// admin marks 'accepted' can be auto-admitted here with a plain query -
// no cross-service API call needed. Cohort applications are checked
// first (the stronger commitment); if someone applied to both, they
// land in the Cohort, not the Club. Picks the chapter's
// applications_open PROGRAM cohort if there is one, else its most
// recently created program cohort - excluding the standing Club Track
// cohort, which is never a destination for a Cohort admission.
async function admitIfAcceptedOnMarketingSite(pool, user) {
  if (!user.chapterId) return null;

  const alreadyMember = await pool.query(
    `SELECT 1 FROM memberships WHERE user_id = $1 LIMIT 1`,
    [user.id]
  );
  if (alreadyMember.rows.length > 0) return null;

  // An admin pasted this email into a cohort's email list (Cohorts page): that cohort comes first.
  try {
    const inv = (await pool.query(
      `SELECT i.id, i.cohort_id, c.kind FROM cohort_invites i JOIN cohorts c ON c.id = i.cohort_id
       WHERE i.email = lower($1) AND i.claimed_at IS NULL AND c.chapter_id = $2 AND c.kind IN ('program', 'club_track')
       ORDER BY i.created_at DESC LIMIT 1`, [user.email, user.chapterId])).rows[0];
    if (inv) {
      const membershipId = uuidv4();
      await pool.query(
        `INSERT INTO memberships (id, cohort_id, user_id, status, decided_at) VALUES ($1, $2, $3, 'admitted', CURRENT_TIMESTAMP)
         ON CONFLICT (cohort_id, user_id) DO UPDATE SET status = 'admitted', decided_at = CURRENT_TIMESTAMP`, [membershipId, inv.cohort_id, user.id]);
      if (inv.kind === 'club_track') await promoteToClub(pool, user.id, user.chapterId); else await promoteToChapter(pool, user.id, user.chapterId);
      await pool.query('UPDATE cohort_invites SET claimed_user_id = $1, claimed_at = NOW() WHERE id = $2', [user.id, inv.id]);
      return { membershipId, cohortId: inv.cohort_id, kind: inv.kind === 'club_track' ? 'club_track' : 'program' };
    }
  } catch (e) { if (!e || e.code !== '42P01') throw e; }   // table not created yet: carry on as before

  const cohortAccepted = await pool.query(
    `SELECT 1 FROM applications WHERE lower(email) = lower($1) AND stage = 'accepted' LIMIT 1`,
    [user.email]
  );
  if (cohortAccepted.rows.length > 0) {
    const cohortResult = await pool.query(
      `SELECT id FROM cohorts WHERE chapter_id = $1 AND kind = 'program'
       ORDER BY (status = 'applications_open') DESC, created_at DESC
       LIMIT 1`,
      [user.chapterId]
    );
    const cohort = cohortResult.rows[0];
    if (!cohort) return null;

    const membershipId = uuidv4();
    await pool.query(
      'INSERT INTO memberships (id, cohort_id, user_id, status) VALUES ($1, $2, $3, $4)',
      [membershipId, cohort.id, user.id, 'admitted']
    );
    await promoteToChapter(pool, user.id, user.chapterId);
    return { membershipId, cohortId: cohort.id, kind: 'program' };
  }

  const clubAccepted = await pool.query(
    `SELECT 1 FROM club_applications WHERE lower(email) = lower($1) AND stage = 'accepted' LIMIT 1`,
    [user.email]
  );
  if (clubAccepted.rows.length > 0) {
    const clubCohortId = await getOrCreateClubCohort(pool, user.chapterId);
    const membershipId = uuidv4();
    await pool.query(
      'INSERT INTO memberships (id, cohort_id, user_id, status) VALUES ($1, $2, $3, $4)',
      [membershipId, clubCohortId, user.id, 'admitted']
    );
    await promoteToClub(pool, user.id, user.chapterId);
    return { membershipId, cohortId: clubCohortId, kind: 'club_track' };
  }

  return null;
}

// GET  /api/v1/memberships                       - my own active membership (admitted/graduated only)
// GET  /api/v1/memberships?application=1          - my own most recent application, any status (for
//                                                    showing "pending"/"waitlisted"/"declined" to the applicant)
// GET  /api/v1/memberships?cohortId=...&status=applied - admin: the application queue for a cohort
// POST /api/v1/memberships {cohortId, userId}      - direct admit, no application needed (admin override)
// POST /api/v1/memberships {action:'apply', cohortId, answers} - a community member applies to a cohort
// POST /api/v1/memberships {action:'decide', membershipId, status} - admin accepts/waitlists/declines
//                                                    an application; accepting does the same chapter/role
//                                                    promotion the direct-admit path does
//
// Deliberately no /:id segment anywhere here - a deployed instance of this
// app was observed never invoking this function at all for URL shapes with
// anything past the resource name in the path (Vercel's routing swallowed
// it before our code ever ran), so everything travels as a query param or
// a body field instead.
async function handle(req, res) {
  const pool = getPool();

  if (req.method === 'GET' && req.query.cohortId) {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;

    const { cohortId } = req.query;
    const status = req.query.status || 'applied';
    const cohortResult = await pool.query('SELECT chapter_id FROM cohorts WHERE id = $1', [cohortId]);
    const cohort = cohortResult.rows[0];
    if (!cohort) return respondError(res, 404, 'Cohort not found');
    if (!canActOnChapter(admin, cohort.chapter_id)) {
      return respondError(res, 403, 'You can only view applications in your own chapter');
    }

    const result = await pool.query(
      `SELECT m.id, m.status, m.answers, m.created_at,
              u.id AS user_id, u.first_name, u.last_name, u.email
       FROM memberships m JOIN users u ON u.id = m.user_id
       WHERE m.cohort_id = $1 AND m.status = $2
       ORDER BY m.created_at ASC`,
      [cohortId, status]
    );
    return respondSuccess(res, 200, { data: result.rows });
  }

  if (req.method === 'GET') {
    const user = requireAuth(req, res);
    if (!user) return;

    // ?counts=1: how many people are in my own group (my cohort, the Club, or the Community). Numbers only, no names.
    if (req.query.counts) {
      if (!user.chapterId) return respondSuccess(res, 200, { data: null });
      const me = (await pool.query('SELECT role FROM users WHERE id = $1', [user.id])).rows[0];
      const role = me ? me.role : user.role;
      if (role === 'cohort_member') {
        const mine = (await pool.query(
          `SELECT m.cohort_id, c.name FROM memberships m JOIN cohorts c ON c.id = m.cohort_id
            WHERE m.user_id = $1 AND m.status IN ('admitted', 'graduated') AND c.kind = 'program' ORDER BY m.created_at DESC LIMIT 1`, [user.id])).rows[0];
        if (!mine) return respondSuccess(res, 200, { data: null });
        const n = (await pool.query(`SELECT COUNT(*)::int AS n FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.cohort_id = $1 AND m.status IN ('admitted', 'graduated') AND u.role = 'cohort_member'`, [mine.cohort_id])).rows[0].n;
        return respondSuccess(res, 200, { data: { kind: 'cohort', count: n, name: mine.name } });
      }
      const roles = role === 'club_member' ? ['club_member'] : ['community_member', 'member'];
      if (!['club_member', 'community_member', 'member'].includes(role)) return respondSuccess(res, 200, { data: null });
      const n = (await pool.query('SELECT COUNT(*)::int AS n FROM users WHERE chapter_id = $1 AND role = ANY($2::text[])', [user.chapterId, roles])).rows[0].n;
      return respondSuccess(res, 200, { data: { kind: role === 'club_member' ? 'club' : 'community', count: n } });
    }

    // ?options=1: what this member can apply to in their chapter (the Club and the open Cohort) and where each stands.
    if (req.query.options) {
      if (!user.chapterId) return respondSuccess(res, 200, { data: { club: null, cohort: null } });
      const cs = (await pool.query(
        `SELECT id, name, kind, status FROM cohorts WHERE chapter_id = $1 AND (kind = 'club_track' OR (kind = 'program' AND status = 'applications_open')) ORDER BY created_at DESC`, [user.chapterId])).rows;
      const mine = (await pool.query(
        `SELECT m.cohort_id, m.status FROM memberships m JOIN cohorts c ON c.id = m.cohort_id WHERE m.user_id = $1 AND c.chapter_id = $2 ORDER BY m.created_at DESC`, [user.id, user.chapterId])).rows;
      const stateOf = (c) => {
        const m = mine.find(x => x.cohort_id === c.id);
        if (!m) return 'open';
        return ({ admitted: 'member', graduated: 'member', applied: 'applied', waitlisted: 'waitlisted', declined: 'declined' })[m.status] || 'open';
      };
      const club = cs.find(c => c.kind === 'club_track'), cohort = cs.find(c => c.kind === 'program');
      return respondSuccess(res, 200, { data: {
        club: club ? { cohortId: club.id, name: club.name, state: stateOf(club) } : null,
        cohort: cohort ? { cohortId: cohort.id, name: cohort.name, state: stateOf(cohort) } : null,
      } });
    }

    const statuses = req.query.application ? ['applied', 'waitlisted', 'declined', 'admitted', 'graduated'] : ['admitted', 'graduated'];
    const result = await pool.query(
      `SELECT m.id, m.status, m.created_at,
              c.id AS cohort_id, c.name AS cohort_name, c.status AS cohort_status,
              ch.id AS chapter_id, ch.name AS chapter_name
       FROM memberships m
       JOIN cohorts c ON c.id = m.cohort_id
       JOIN chapters ch ON ch.id = c.chapter_id
       WHERE m.user_id = $1 AND m.status = ANY($2)
       ORDER BY m.created_at DESC
       LIMIT 1`,
      [user.id, statuses]
    );
    return respondSuccess(res, 200, { data: result.rows[0] || null });
  }

  // A member leaves the Club or Cohort themselves. Their membership is kept as history ("withdrawn", by themselves),
  // they go back to Community, and the admins can see it under Members -> Withdrawn.
  if (req.method === 'POST' && (req.body || {}).action === 'leave') {
    const user = requireAuth(req, res);
    if (!user) return;
    const me = (await pool.query('SELECT id, role FROM users WHERE id = $1', [user.id])).rows[0];
    if (!me || !['club_member', 'cohort_member'].includes(me.role)) return respondError(res, 400, 'You are not in the Club or a Cohort.');
    const note = typeof req.body.note === 'string' && req.body.note.trim() ? req.body.note.trim().slice(0, 300) : null;
    const hasWd = await hasColumns(pool, 'memberships', ['withdrawn_at', 'withdrawn_by', 'withdrawn_note']);
    const leaving = (await pool.query(`SELECT cohort_id FROM memberships WHERE user_id = $1 AND status IN ('admitted', 'graduated')`, [user.id])).rows.map(r => r.cohort_id);
    await pool.query(
      `UPDATE memberships SET status = 'withdrawn', decided_at = CURRENT_TIMESTAMP${hasWd ? ', withdrawn_at = CURRENT_TIMESTAMP, withdrawn_by = $2, withdrawn_note = $3' : ''}
       WHERE user_id = $1 AND status IN ('admitted', 'graduated')`, hasWd ? [user.id, user.id, note] : [user.id]);
    if (leaving.length && await hasColumns(pool, 'cohort_invites', ['cohort_id', 'email', 'claimed_user_id'])) {
      await pool.query(`DELETE FROM cohort_invites WHERE cohort_id = ANY($1::uuid[]) AND (claimed_user_id = $2 OR lower(email) = (SELECT lower(email) FROM users WHERE id = $2))`, [leaving, user.id]);
    }
    await pool.query(`UPDATE users SET role = 'community_member' WHERE id = $1 AND role IN ('club_member', 'cohort_member')`, [user.id]);
    await require('./leaveAlert').notifyAdminsOfLeave(pool, { userId: user.id, cohortIds: leaving, note });
    return respondSuccess(res, 200, { ok: true });
  }

  if (req.method === 'POST' && (req.body || {}).action === 'apply') {
    const user = requireAuth(req, res);
    if (!user) return;

    const { cohortId, answers } = req.body || {};
    if (!cohortId) return respondError(res, 400, 'cohortId is required');

    const cohortResult = await pool.query('SELECT id, status, kind FROM cohorts WHERE id = $1', [cohortId]);
    const cohort = cohortResult.rows[0];
    if (!cohort) return respondError(res, 404, 'Cohort not found');
    // The Club is a standing track people can apply to any time; Cohorts only while applications are open.
    if (cohort.status !== 'applications_open' && cohort.kind !== 'club_track') {
      return respondError(res, 409, 'This cohort is not accepting applications right now');
    }

    // The Club is open to all: joining is instant, with nothing to review. (Cohorts still go through applications.)
    if (cohort.kind === 'club_track') {
      const me = (await pool.query('SELECT role, chapter_id FROM users WHERE id = $1', [user.id])).rows[0];
      if (!me || !['member', 'community_member', 'club_member'].includes(me.role)) return respondError(res, 409, 'You are already in a Cohort, so you do not need to join the Club.');
      const chapterId = me.chapter_id || user.chapterId;
      if (!chapterId) return respondError(res, 400, 'Your account is not linked to a chapter yet.');
      const joined = await joinClub(pool, user.id, chapterId);
      return respondSuccess(res, 201, { cohortId: joined.clubId, status: 'admitted' });
    }

    // Someone who withdrew earlier can apply again: their old row is brought back as a fresh application.
    const prev = (await pool.query('SELECT id, status FROM memberships WHERE cohort_id = $1 AND user_id = $2', [cohortId, user.id])).rows[0];
    if (prev && prev.status === 'withdrawn') {
      await pool.query(`UPDATE memberships SET status = 'applied', answers = $1, decided_at = NULL WHERE id = $2`, [answers || null, prev.id]);
      return respondSuccess(res, 201, { id: prev.id, cohortId, status: 'applied' });
    }
    const membershipId = uuidv4();
    try {
      await pool.query(
        'INSERT INTO memberships (id, cohort_id, user_id, status, answers) VALUES ($1, $2, $3, $4, $5)',
        [membershipId, cohortId, user.id, 'applied', answers || null]
      );
    } catch (err) {
      if (err.code === '23505') return respondError(res, 409, 'You already applied to this cohort');
      throw err;
    }
    return respondSuccess(res, 201, { id: membershipId, cohortId, status: 'applied' });
  }

  if (req.method === 'POST' && (req.body || {}).action === 'decide') {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;

    const { membershipId, status } = req.body || {};
    if (!membershipId) return respondError(res, 400, 'membershipId is required');
    if (!DECISION_STATUSES.includes(status)) {
      return respondError(res, 400, `status must be one of: ${DECISION_STATUSES.join(', ')}`);
    }

    const result = await pool.query(
      `SELECT m.user_id, c.chapter_id, c.kind FROM memberships m JOIN cohorts c ON c.id = m.cohort_id WHERE m.id = $1`,
      [membershipId]
    );
    const membership = result.rows[0];
    if (!membership) return respondError(res, 404, 'Application not found');
    if (!canActOnChapter(admin, membership.chapter_id)) {
      return respondError(res, 403, 'You can only decide on applications in your own chapter');
    }

    await pool.query(
      `UPDATE memberships SET status = $1, decided_at = CURRENT_TIMESTAMP WHERE id = $2`,
      [status, membershipId]
    );
    if (status === 'admitted') {
      if (membership.kind === 'club_track') {
        await promoteToClub(pool, membership.user_id, membership.chapter_id);
      } else {
        await promoteToChapter(pool, membership.user_id, membership.chapter_id);
      }
    }
    return respondSuccess(res, 200, { id: membershipId, status });
  }

  // Backfill for the registration-time auto-admit above: catches eHub
  // users who registered before being marked 'accepted' on the
  // marketing site (or before this sync existed at all). Admits
  // everyone matching in one go - these people are already vetted,
  // there's nothing for an admin to individually decide on.
  if (req.method === 'POST' && (req.body || {}).action === 'sync-accepted') {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;

    const { cohortId } = req.body || {};
    if (!cohortId) return respondError(res, 400, 'cohortId is required');

    const cohortResult = await pool.query('SELECT id, chapter_id, kind FROM cohorts WHERE id = $1', [cohortId]);
    const cohort = cohortResult.rows[0];
    if (!cohort) return respondError(res, 404, 'Cohort not found');
    if (!canActOnChapter(admin, cohort.chapter_id)) {
      return respondError(res, 403, 'You can only admit students into your own chapter');
    }

    const isClub = cohort.kind === 'club_track';
    const applicationsTable = isClub ? 'club_applications' : 'applications';
    const candidates = await pool.query(
      `SELECT u.id, u.first_name, u.last_name, u.email FROM users u
       JOIN ${applicationsTable} a ON lower(a.email) = lower(u.email) AND a.stage = 'accepted'
       WHERE u.chapter_id = $1
         AND ${isClub
           ? `NOT EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = u.id)
              AND NOT EXISTS (SELECT 1 FROM applications ca WHERE lower(ca.email) = lower(u.email) AND ca.stage = 'accepted')`   // accepted for the Cohort: the Cohort comes first
           : `NOT EXISTS (SELECT 1 FROM memberships m JOIN cohorts mc ON mc.id = m.cohort_id WHERE m.user_id = u.id AND mc.kind <> 'club_track')`}`,   // Club-only members move up into the Cohort
      [cohort.chapter_id]
    );

    const admitted = [];
    for (const user of candidates.rows) {
      const membershipId = uuidv4();
      await pool.query(
        'INSERT INTO memberships (id, cohort_id, user_id, status) VALUES ($1, $2, $3, $4)',
        [membershipId, cohortId, user.id, 'admitted']
      );
      if (isClub) {
        await promoteToClub(pool, user.id, cohort.chapter_id);
      } else {
        await promoteToChapter(pool, user.id, cohort.chapter_id);
      }
      admitted.push({ id: user.id, firstName: user.first_name, lastName: user.last_name, email: user.email });
    }

    return respondSuccess(res, 200, { admitted });
  }

  if (req.method === 'POST') {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;

    const { cohortId, userId } = req.body || {};
    if (!cohortId || !userId) {
      return respondError(res, 400, 'cohortId and userId are required');
    }

    const cohortResult = await pool.query('SELECT id, chapter_id, kind FROM cohorts WHERE id = $1', [cohortId]);
    const cohort = cohortResult.rows[0];
    if (!cohort) return respondError(res, 404, 'Cohort not found');
    if (!canActOnChapter(admin, cohort.chapter_id)) {
      return respondError(res, 403, 'You can only admit students into your own chapter');
    }

    let membershipId = uuidv4();
    // A person who was taken off the cohort earlier (withdrawn, declined...) still has a row for it, kept as
    // history. Adding them again brings that row back instead of failing on the one-row-per-person rule.
    const existing = (await pool.query('SELECT id, status FROM memberships WHERE cohort_id = $1 AND user_id = $2', [cohortId, userId])).rows[0];
    if (existing) {
      if (['admitted', 'graduated'].includes(existing.status)) {
        return respondError(res, 409, 'This person is already in this cohort.');
      }
      await pool.query('UPDATE memberships SET status = $1, decided_at = CURRENT_TIMESTAMP WHERE id = $2', ['admitted', existing.id]);
      membershipId = existing.id;
    } else {
      try {
        await pool.query(
          'INSERT INTO memberships (id, cohort_id, user_id, status) VALUES ($1, $2, $3, $4)',
          [membershipId, cohortId, userId, 'admitted']
        );
      } catch (err) {
        if (err.code === '23505') { // two admins added them at the same moment
          return respondError(res, 409, 'This person is already in this cohort.');
        }
        throw err;
      }
    }

    if (cohort.kind === 'club_track') {
      await promoteToClub(pool, userId, cohort.chapter_id);
    } else {
      await promoteToChapter(pool, userId, cohort.chapter_id);
    }

    return respondSuccess(res, 201, { id: membershipId, cohortId, userId, status: 'admitted' });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle, admitIfAcceptedOnMarketingSite, getOrCreateClubCohort, joinClub, promoteToChapter, promoteToClub, reconcileTiers };
