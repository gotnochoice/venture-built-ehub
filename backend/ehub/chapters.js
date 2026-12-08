const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole } = require('./access');
const { randomUUID: uuidv4 } = require('crypto');   // Node's built-in

// GET /api/v1/chapters      - list chapters (any logged-in user)
// POST /api/v1/chapters     - create a chapter (super_admin only)
async function handle(req, res, { id }) {
  const pool = getPool();

  if (req.method === 'GET' && !id) {
    if (!requireAuth(req, res)) return;
    const result = await pool.query(
      `SELECT c.id, c.name, c.slug, c.created_at, u.name AS university_name
       FROM chapters c JOIN universities u ON u.id = c.university_id
       ORDER BY c.created_at ASC`
    );
    return respondSuccess(res, 200, { data: result.rows });
  }

  if (req.method === 'POST' && !id) {
    const user = requireRole(req, res, ['super_admin']);
    if (!user) return;

    // Delete a chapter. If it has anything in it, everything moves to another chapter first: members and admins,
    // cohorts, sessions, announcements, resources, opportunities, rooms, pods, problems and reports.
    if ((req.body || {}).action === 'delete-chapter') {
      const { chapterId, moveTo, force } = req.body;
      const ch = (await pool.query('SELECT id, name FROM chapters WHERE id = $1', [chapterId])).rows[0];
      if (!ch) return respondError(res, 404, 'Chapter not found');
      const total = (await pool.query('SELECT COUNT(*)::int AS n FROM chapters')).rows[0].n;
      if (total <= 1) return respondError(res, 400, 'This is your only chapter, so it cannot be deleted.');
      const count = async (table, where = 'chapter_id = $1') => { try { return (await pool.query(`SELECT COUNT(*)::int AS n FROM ${table} WHERE ${where}`, [ch.id])).rows[0].n; } catch (e) { return 0; } };
      const counts = {
        members: await count('users'), cohorts: await count('cohorts', "chapter_id = $1 AND kind <> 'club_track'"),
        sessions: await count('sessions'), announcements: await count('announcements'), resources: await count('resources'),
        opportunities: await count('opportunities'), rooms: await count('forum_rooms'), pods: await count('pods'),
        problems: await count('problems'), reports: await count('reports'),
      };
      const hasStuff = Object.values(counts).some(n => n > 0);
      if (hasStuff && !moveTo) return res.status(409).json({ error: 'This chapter has things in it. Choose where to move them.', needsTarget: true, name: ch.name, counts });
      let target = null;
      if (moveTo) {
        if (moveTo === ch.id) return respondError(res, 400, 'Choose a different chapter to move things to.');
        target = (await pool.query('SELECT id, name FROM chapters WHERE id = $1', [moveTo])).rows[0];
        if (!target) return respondError(res, 404, 'The chapter to move things to was not found.');
      }
      if (hasStuff && force !== true) return res.status(409).json({ error: 'Please confirm.', needsConfirm: true, name: ch.name, targetName: target.name, counts });
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        if (target) {
          for (const t of ['users', 'announcements', 'forum_rooms', 'opportunities', 'pods', 'problems', 'reports', 'resources', 'sessions']) {
            await client.query(`UPDATE ${t} SET chapter_id = $1 WHERE chapter_id = $2`, [target.id, ch.id]);
          }
          // Cohorts move across. The standing Club track merges into the other chapter's Club track.
          await client.query(`UPDATE cohorts SET chapter_id = $1 WHERE chapter_id = $2 AND kind <> 'club_track'`, [target.id, ch.id]);
          const clubs = (await client.query(`SELECT id FROM cohorts WHERE chapter_id = $1 AND kind = 'club_track'`, [ch.id])).rows;
          for (const club of clubs) {
            const tc = (await client.query(`SELECT id FROM cohorts WHERE chapter_id = $1 AND kind = 'club_track' LIMIT 1`, [target.id])).rows[0];
            if (tc) {
              await client.query(
                `UPDATE memberships SET cohort_id = $1 WHERE cohort_id = $2 AND user_id NOT IN (SELECT user_id FROM memberships WHERE cohort_id = $1)`, [tc.id, club.id]);
              await client.query('DELETE FROM sessions WHERE cohort_id = $1', [club.id]);
              await client.query('DELETE FROM cohorts WHERE id = $1', [club.id]);
            } else {
              await client.query('UPDATE cohorts SET chapter_id = $1 WHERE id = $2', [target.id, club.id]);
            }
          }
        }
        await client.query('DELETE FROM chapters WHERE id = $1', [ch.id]);
        await client.query('COMMIT');
      } catch (e) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('[chapters/delete]', e);
        return respondError(res, 500, 'Could not delete it. Nothing was changed.');
      } finally { client.release(); }
      return respondSuccess(res, 200, { data: { deleted: ch.name, movedTo: target && target.name, counts } });
    }

    const { universityName, name, slug } = req.body || {};
    if (!universityName || !name || !slug) {
      return respondError(res, 400, 'universityName, name, and slug are required');
    }

    let university = await pool.query('SELECT id FROM universities WHERE name = $1', [universityName]);
    let universityId;
    if (university.rows.length > 0) {
      universityId = university.rows[0].id;
    } else {
      universityId = uuidv4();
      await pool.query('INSERT INTO universities (id, name) VALUES ($1, $2)', [universityId, universityName]);
    }

    const chapterId = uuidv4();
    try {
      await pool.query(
        'INSERT INTO chapters (id, university_id, name, slug) VALUES ($1, $2, $3, $4)',
        [chapterId, universityId, name, slug]
      );
    } catch (err) {
      if (err.code === '23505') { // unique_violation on slug
        return respondError(res, 409, 'A chapter with that slug already exists');
      }
      throw err;
    }

    return respondSuccess(res, 201, { id: chapterId, universityId, name, slug });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
