const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { randomUUID: uuidv4 } = require('crypto');   // Node's built-in
const { hasColumns } = require('./schemaCheck');

const COHORT_TIER_ROLES = ['club_member', 'cohort_member', 'chapter_admin', 'super_admin'];

// GET  /api/v1/resources               - list resources visible to the current user
//                                         (chapter-scoped; cohort-only ones hidden from community members)
// POST /api/v1/resources                - add a resource (chapter_admin of their own chapter, or super_admin)
async function handle(req, res) {
  const pool = getPool();

  if (req.method === 'GET') {
    const user = requireAuth(req, res);
    if (!user) return;

    const isAdmin = ['chapter_admin', 'super_admin'].includes(user.role);
    const { chapterId: requestedChapterId } = req.query;

    // Admins managing the Resources list pass chapterId explicitly and see
    // every resource in that chapter, visibility included - this is the
    // same query the member-facing fetch below uses, just without the
    // visibility gate, since admins decide the gate rather than live behind it.
    if (isAdmin && requestedChapterId) {
      if (!canActOnChapter(user, requestedChapterId)) {
        return respondError(res, 403, 'You can only view resources in your own chapter');
      }
      const result = await pool.query(
        `SELECT id, title, description, resource_type, file_url, category, visibility, created_at, learn_module_id
         FROM resources WHERE chapter_id = $1 ORDER BY created_at DESC`,
        [requestedChapterId]
      );
      return respondSuccess(res, 200, { data: result.rows });
    }

    // A reading shown inside the hub: the readable text of a library link (never of an address someone typed in).
    // Learn readings open for everyone signed in (members, mentors); the chapter's own library only for the cohort tier.
    if (req.query.read) {
      if (!/^[0-9a-f-]{36}$/i.test(String(req.query.read))) return respondError(res, 400, 'Not a resource');
      const cohortTier = COHORT_TIER_ROLES.includes(user.role) && user.chapterId;
      const row = (await pool.query(
        `SELECT id, title, file_url FROM resources WHERE id = $1 AND (learn_module_id IS NOT NULL OR ($2::uuid IS NOT NULL AND chapter_id = $2::uuid))`,
        [req.query.read, cohortTier ? user.chapterId : null])).rows[0];
      if (!row) return respondError(res, 404, 'Not found');
      const r = await require('./reader').fetchArticle(row.file_url);
      if (r.error) return respondSuccess(res, 200, { data: null, error: r.error, url: row.file_url });
      return respondSuccess(res, 200, { data: { title: r.article.title || row.title, blocks: r.article.blocks, source: r.article.source } });
    }

    if (!user.chapterId) return respondSuccess(res, 200, { data: [] });

    // Resources is a Cohort/Club page - Community gets the same curriculum
    // through Learn (GET /api/v1/learn), so there's nothing to list here.
    const viewerIsCohortTier = COHORT_TIER_ROLES.includes(user.role);
    if (!viewerIsCohortTier) return respondSuccess(res, 200, { data: [] });
    const progressOn = await hasColumns(pool, 'resource_progress', ['user_id', 'resource_id']);
    let sql = `
      SELECT r.id, r.title, r.description, r.resource_type, r.file_url, r.category, r.visibility, r.created_at,
             ${progressOn ? 'EXISTS (SELECT 1 FROM resource_progress p WHERE p.resource_id = r.id AND p.user_id = $2) AS my_done,' : ''}
             m.module_number, m.title AS module_title, m.description AS module_description
      FROM resources r
      LEFT JOIN learn_modules m ON m.id = r.learn_module_id
      WHERE (r.chapter_id = $1 OR r.learn_module_id IS NOT NULL)
    `;
    const params = progressOn ? [user.chapterId, user.id] : [user.chapterId];

    // Learn modules are global (every chapter shares one curriculum), so a
    // module-linked resource shows up for every chapter, not just the one
    // whose admin happened to upload it.

    const { type } = req.query;
    if (type) {
      params.push(type);
      sql += ` AND r.resource_type = $${params.length}`;
    }

    // Best watch order, not upload order: module-linked resources follow
    // the syllabus sequence (module 1's resources before module 2's, and
    // so on); resources with no module sort after, oldest first.
    sql += ' ORDER BY m.module_number ASC NULLS LAST, r.created_at ASC';
    const result = await pool.query(sql, params);
    return respondSuccess(res, 200, { data: result.rows });
  }

  // A member marks a video as watched or a reading as read (or takes it back).
  if (req.method === 'POST' && (req.body || {}).action === 'progress') {
    const user = requireAuth(req, res);
    if (!user) return;
    if (!(await hasColumns(pool, 'resource_progress', ['user_id', 'resource_id']))) return respondError(res, 503, 'Marking things as done is not switched on yet. Please check back soon.');
    const found = (await pool.query('SELECT id FROM resources WHERE id = $1 AND (chapter_id = $2 OR learn_module_id IS NOT NULL)', [req.body.id, user.chapterId])).rows[0];
    if (!found) return respondError(res, 404, 'Not found');
    if (req.body.done === false) await pool.query('DELETE FROM resource_progress WHERE user_id = $1 AND resource_id = $2', [user.id, found.id]);
    else await pool.query('INSERT INTO resource_progress (user_id, resource_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [user.id, found.id]);
    return respondSuccess(res, 200, { ok: true, done: req.body.done !== false });
  }

  // Admin: change the order of a module's videos and readings, or move one to another module.
  //   {action:'move-learn', id, direction:'up'|'down'}   swaps it with its neighbour in the same module
  //   {action:'set-module', id, learnModuleId}            moves it to the end of another module
  // (The order the members see is the order the items were added, so moving swaps their "added" times. Nothing else changes.)
  if (req.method === 'POST' && ['move-learn', 'set-module'].includes((req.body || {}).action)) {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;
    const b = req.body || {};
    const UUID = /^[0-9a-f-]{36}$/i;
    if (!UUID.test(String(b.id || ''))) return respondError(res, 400, 'Which item?');
    const item = (await pool.query('SELECT id, learn_module_id FROM resources WHERE id = $1 AND learn_module_id IS NOT NULL', [b.id])).rows[0];
    if (!item) return respondError(res, 404, 'That item is not in a Learn module.');
    if (b.action === 'set-module') {
      if (!UUID.test(String(b.learnModuleId || '')) || !(await pool.query('SELECT 1 FROM learn_modules WHERE id = $1', [b.learnModuleId])).rows.length) return respondError(res, 400, 'Pick a module.');
      await pool.query('UPDATE resources SET learn_module_id = $2, created_at = (SELECT COALESCE(MAX(created_at), now()) + interval \'1 second\' FROM resources WHERE learn_module_id = $2) WHERE id = $1', [item.id, b.learnModuleId]);
      return respondSuccess(res, 200, { ok: true });
    }
    if (!['up', 'down'].includes(b.direction)) return respondError(res, 400, 'Up or down?');
    const list = (await pool.query('SELECT id, created_at FROM resources WHERE learn_module_id = $1 ORDER BY created_at ASC, id ASC', [item.learn_module_id])).rows;
    const i = list.findIndex(x => x.id === item.id), j = b.direction === 'up' ? i - 1 : i + 1;
    if (j < 0 || j >= list.length) return respondSuccess(res, 200, { ok: true, moved: false });
    // Give the whole module a clean, distinct order first (some items share a time), then swap the two.
    const order = list.map(x => x.id); [order[i], order[j]] = [order[j], order[i]];
    await pool.query(`UPDATE resources r SET created_at = base.t + (o.n * interval '1 second')
                        FROM (SELECT $1::uuid[] AS ids) x,
                             LATERAL unnest(x.ids) WITH ORDINALITY AS o(id, n),
                             (SELECT MIN(created_at) AS t FROM resources WHERE learn_module_id = $2) base
                       WHERE r.id = o.id`, [order, item.learn_module_id]);
    return respondSuccess(res, 200, { ok: true, moved: true });
  }

  if (req.method === 'POST') {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;

    const { title, description, resourceType, fileUrl, category, visibility, chapterId, learnModuleId } = req.body || {};
    if (!title || !fileUrl) return respondError(res, 400, 'title and fileUrl are required');
    if (visibility && !['all', 'cohort'].includes(visibility)) {
      return respondError(res, 400, "visibility must be 'all' or 'cohort'");
    }

    // chapter_admin always posts to their own chapter; super_admin must
    // say which chapter this resource belongs to (they don't have one
    // of their own).
    const targetChapterId = admin.role === 'super_admin' ? chapterId : admin.chapterId;
    if (!targetChapterId) return respondError(res, 400, 'chapterId is required');
    if (!canActOnChapter(admin, targetChapterId)) {
      return respondError(res, 403, 'You can only add resources to your own chapter');
    }

    const resourceId = uuidv4();
    await pool.query(
      `INSERT INTO resources (id, title, description, resource_type, file_url, category, chapter_id, visibility, created_by, learn_module_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [resourceId, title, description || null, resourceType || null, fileUrl, category || null,
       targetChapterId, visibility || 'all', admin.id, learnModuleId || null]
    );
    return respondSuccess(res, 201, { id: resourceId, title, visibility: visibility || 'all' });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
