const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { randomUUID: uuidv4 } = require('crypto');   // Node's built-in

const COHORT_TIER_ROLES = ['club_member', 'cohort_member', 'chapter_admin', 'super_admin'];

// GET  /api/v1/announcements               - member-facing: visible announcements
//                                             in my chapter (audience='all' for
//                                             everyone, 'cohort' only if I'm cohort tier)
// GET  /api/v1/announcements?chapterId=...&all=1  - admin: every announcement in
//                                             a chapter, for managing them
// POST /api/v1/announcements {chapterId, title, body, audience}  - admin: post one
async function handle(req, res) {
  const pool = getPool();

  if (req.method === 'GET' && req.query.all) {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;
    if (!canActOnChapter(admin, req.query.chapterId)) {
      return respondError(res, 403, 'You can only view announcements in your own chapter');
    }
    const result = await pool.query(
      `SELECT a.id, a.title, a.body, a.audience, a.created_at, u.first_name, u.last_name
       FROM announcements a JOIN users u ON u.id = a.author_id
       WHERE a.chapter_id = $1 ORDER BY a.created_at DESC`,
      [req.query.chapterId]
    );
    return respondSuccess(res, 200, { data: result.rows });
  }

  if (req.method === 'GET') {
    const user = requireAuth(req, res);
    if (!user) return;
    if (!user.chapterId) return respondSuccess(res, 200, { data: [] });

    const audiences = COHORT_TIER_ROLES.includes(user.role) ? ['all', 'cohort'] : ['all'];
    const result = await pool.query(
      `SELECT a.id, a.title, a.body, a.audience, a.created_at, u.first_name, u.last_name
       FROM announcements a JOIN users u ON u.id = a.author_id
       WHERE a.chapter_id = $1 AND a.audience = ANY($2)
       ORDER BY a.created_at DESC`,
      [user.chapterId, audiences]
    );
    return respondSuccess(res, 200, { data: result.rows });
  }

  if (req.method === 'POST') {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;

    const { chapterId, title, body, audience } = req.body || {};
    if (!chapterId || !title || !body) return respondError(res, 400, 'chapterId, title, and body are required');
    if (audience && !['all', 'cohort'].includes(audience)) {
      return respondError(res, 400, "audience must be 'all' or 'cohort'");
    }
    if (!canActOnChapter(admin, chapterId)) {
      return respondError(res, 403, 'You can only post announcements in your own chapter');
    }

    const announcementId = uuidv4();
    await pool.query(
      `INSERT INTO announcements (id, chapter_id, author_id, title, body, audience) VALUES ($1, $2, $3, $4, $5, $6)`,
      [announcementId, chapterId, admin.id, title, body, audience || 'all']
    );
    return respondSuccess(res, 201, { id: announcementId });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
