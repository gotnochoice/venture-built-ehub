const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { v4: uuidv4 } = require('uuid');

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

    if (!user.chapterId) return respondSuccess(res, 200, { data: [] });

    const viewerIsCohortTier = COHORT_TIER_ROLES.includes(user.role);
    let sql = `
      SELECT r.id, r.title, r.description, r.resource_type, r.file_url, r.category, r.visibility, r.created_at,
             m.module_number, m.title AS module_title, m.description AS module_description
      FROM resources r
      LEFT JOIN learn_modules m ON m.id = r.learn_module_id
      WHERE (r.chapter_id = $1 OR r.learn_module_id IS NOT NULL)
    `;
    const params = [user.chapterId];

    // Learn-module resources are Community's self-paced curriculum - they
    // see those through the Learn tab, not duplicated here. Cohort/Club
    // have no Learn tab (real curriculum instead), so the same resources
    // surface in their Resources library rather than nowhere.
    // Learn modules are global (every chapter shares one curriculum), so a
    // module-linked resource shows up for every chapter, not just the one
    // whose admin happened to upload it.
    if (!viewerIsCohortTier) {
      sql += ` AND r.visibility = 'all' AND r.learn_module_id IS NULL`;
    }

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
