const { getPool } = require('../db');
const { hasColumns } = require('./schemaCheck');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { randomUUID: uuidv4 } = require('crypto');   // Node's built-in

// GET  /api/v1/cohorts?chapterId=...                          - list cohorts, optionally by chapter
// POST /api/v1/cohorts                                        - create a cohort (chapter_admin of that chapter, or super_admin)
// POST /api/v1/cohorts {action:'clone-curriculum', cohortId}  - clone the master 12-week curriculum into this cohort
//
// Cloning deliberately isn't a /:id/clone-curriculum path segment -
// a deployed instance of this app was observed never invoking this
// function at all for URL shapes with anything past the resource
// name in the path (Vercel's routing swallowed it before our code
// ever ran), so it travels as an action field in a plain POST body
// instead, same shape as creating a cohort.
async function handle(req, res) {
  const pool = getPool();
  const isCloneAction = req.method === 'POST' && (req.body || {}).action === 'clone-curriculum';

  if (req.method === 'GET') {
    if (!requireAuth(req, res)) return;
    const { chapterId } = req.query;
    const params = [];
    const withOb = await hasColumns(pool, 'cohorts', ['onboarding_required']);
    let sql = `SELECT id, chapter_id, name, capacity, status, kind, starts_on, created_at${withOb ? ', onboarding_required' : ''} FROM cohorts`;
    if (chapterId) {
      sql += ' WHERE chapter_id = $1';
      params.push(chapterId);
    }
    sql += ' ORDER BY created_at DESC';
    const result = await pool.query(sql, params);
    return respondSuccess(res, 200, { data: result.rows });
  }

  if (isCloneAction) {
    const user = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!user) return;

    const { cohortId } = req.body || {};
    if (!cohortId) return respondError(res, 400, 'cohortId is required');

    const cohortResult = await pool.query('SELECT id, chapter_id, kind FROM cohorts WHERE id = $1', [cohortId]);
    const cohort = cohortResult.rows[0];
    if (!cohort) return respondError(res, 404, 'Cohort not found');
    if (!canActOnChapter(user, cohort.chapter_id)) {
      return respondError(res, 403, 'You can only manage cohorts in your own chapter');
    }
    if (cohort.kind === 'club_track') {
      return respondError(res, 409, "The Club Track has its own curriculum - don't clone the Cohort's template into it. Add its weeks directly instead.");
    }

    const existing = await pool.query('SELECT COUNT(*)::int AS count FROM weeks WHERE cohort_id = $1', [cohortId]);
    if (existing.rows[0].count > 0) {
      return respondError(res, 409, 'This cohort already has a curriculum. Clone skipped.');
    }

    const template = await pool.query('SELECT week_number, title, format FROM curriculum_weeks ORDER BY week_number ASC');
    if (template.rows.length === 0) {
      return respondError(res, 500, 'No curriculum template found. Run the seed in database/migrations/ehub_schema.sql first.');
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const week of template.rows) {
        await client.query(
          'INSERT INTO weeks (id, cohort_id, week_number, title, format) VALUES ($1, $2, $3, $4, $5)',
          [uuidv4(), cohortId, week.week_number, week.title, week.format]
        );
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    return respondSuccess(res, 201, { message: `Cloned ${template.rows.length} weeks into cohort`, cohortId });
  }

  if (req.method === 'POST') {
    const user = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!user) return;

    // Change a cohort's status: accepting the waiting list, running, or finished.
    if ((req.body || {}).action === 'set-status') {
      const { cohortId, status } = req.body;
      if (!['applications_open', 'running', 'completed'].includes(status)) return respondError(res, 400, 'Choose waiting list open, running or finished.');
      const c = (await pool.query('SELECT id, chapter_id, kind FROM cohorts WHERE id = $1', [cohortId])).rows[0];
      if (!c) return respondError(res, 404, 'Cohort not found');
      if (!canActOnChapter(user, c.chapter_id)) return respondError(res, 403, 'You can only change cohorts in your own chapter');
      if (c.kind === 'club_track') return respondError(res, 400, 'The Club track is always open and has no status.');
      await pool.query('UPDATE cohorts SET status = $2 WHERE id = $1', [c.id, status]);
      return respondSuccess(res, 200, { data: { ok: true, status } });
    }

    // Set (or clear) the day a cohort starts. The idea deadline (end of week 2) is counted from it.
    if ((req.body || {}).action === 'set-start') {
      const { cohortId, startsOn } = req.body;
      const c = (await pool.query('SELECT id, chapter_id FROM cohorts WHERE id = $1', [cohortId])).rows[0];
      if (!c) return respondError(res, 404, 'Cohort not found');
      if (!canActOnChapter(user, c.chapter_id)) return respondError(res, 403, 'You can only change cohorts in your own chapter');
      if (startsOn && !/^\d{4}-\d{2}-\d{2}$/.test(String(startsOn))) return respondError(res, 400, 'Pick a valid date.');
      await pool.query('UPDATE cohorts SET starts_on = $2 WHERE id = $1', [c.id, startsOn || null]);
      return respondSuccess(res, 200, { data: { ok: true, startsOn: startsOn || null } });
    }

    // Delete a cohort. Asks first if members are in it (they go back to Community; nothing else of theirs is touched).
    if ((req.body || {}).action === 'delete-cohort') {
      const { cohortId, force } = req.body;
      const c = (await pool.query('SELECT id, chapter_id, kind, name FROM cohorts WHERE id = $1', [cohortId])).rows[0];
      if (!c) return respondError(res, 404, 'Cohort not found');
      if (!canActOnChapter(user, c.chapter_id)) return respondError(res, 403, 'You can only delete cohorts in your own chapter');
      if (c.kind === 'club_track') return respondError(res, 400, 'The Club track is permanent and cannot be deleted.');
      const n = async (sql) => (await pool.query(sql, [c.id])).rows[0].n;
      const counts = {
        members: await n(`SELECT COUNT(*)::int AS n FROM memberships WHERE cohort_id = $1 AND status IN ('admitted', 'graduated')`),
        applications: await n(`SELECT COUNT(*)::int AS n FROM memberships WHERE cohort_id = $1 AND status NOT IN ('admitted', 'graduated')`),
        weeks: await n('SELECT COUNT(*)::int AS n FROM weeks WHERE cohort_id = $1'),
        sessions: await n('SELECT COUNT(*)::int AS n FROM sessions WHERE cohort_id = $1 OR week_id IN (SELECT id FROM weeks WHERE cohort_id = $1)'),
      };
      if ((counts.members || counts.weeks || counts.sessions || counts.applications) && force !== true) {
        return res.status(409).json({ error: 'This cohort has things in it.', needsConfirm: true, name: c.name, counts });
      }
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        // People whose only programme is this cohort go back to Community.
        await client.query(
          `UPDATE users SET role = 'community_member'
           WHERE role = 'cohort_member' AND id IN (SELECT user_id FROM memberships WHERE cohort_id = $1 AND status IN ('admitted', 'graduated'))
             AND NOT EXISTS (SELECT 1 FROM memberships m2 WHERE m2.user_id = users.id AND m2.cohort_id <> $1 AND m2.status IN ('admitted', 'graduated'))`, [c.id]);
        await client.query('DELETE FROM sessions WHERE cohort_id = $1 OR week_id IN (SELECT id FROM weeks WHERE cohort_id = $1)', [c.id]);
        await client.query('DELETE FROM cohorts WHERE id = $1', [c.id]);
        await client.query('COMMIT');
      } catch (e) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('[cohorts/delete]', e);
        return respondError(res, 500, 'Could not delete it. Nothing was changed.');
      } finally { client.release(); }
      return respondSuccess(res, 200, { data: { deleted: c.name, counts } });
    }

    const { chapterId, name, capacity, startsOn } = req.body || {};
    if (!chapterId || !name) {
      return respondError(res, 400, 'chapterId and name are required');
    }
    if (!canActOnChapter(user, chapterId)) {
      return respondError(res, 403, 'You can only create cohorts in your own chapter');
    }

    const cohortId = uuidv4();
    await pool.query(
      'INSERT INTO cohorts (id, chapter_id, name, capacity, starts_on) VALUES ($1, $2, $3, $4, $5)',
      [cohortId, chapterId, name, capacity ?? null, startsOn ?? null]
    );
    return respondSuccess(res, 201, { id: cohortId, chapterId, name, capacity: capacity ?? null, status: 'applications_open' });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
