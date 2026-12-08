const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireRole, canActOnChapter } = require('./access');
const { randomUUID: uuidv4 } = require('crypto');   // Node's built-in

const STATUSES = ['picked', 'contacted', 'published'];

// GET  /api/v1/spotlights?chapterId=...          - admin: every spotlight in a chapter
// POST /api/v1/spotlights {userId, note}         - admin: pick a member to feature
// POST /api/v1/spotlights {action:'update-status', id, status, note}
//                                                 - admin: move it along (picked -> contacted -> published)
async function handle(req, res) {
  const pool = getPool();
  const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
  if (!admin) return;

  if (req.method === 'GET') {
    const { chapterId } = req.query;
    if (!chapterId) return respondError(res, 400, 'chapterId is required');
    if (!canActOnChapter(admin, chapterId)) {
      return respondError(res, 403, 'You can only view spotlights in your own chapter');
    }
    const result = await pool.query(
      `SELECT sp.id, sp.note, sp.status, sp.created_at, sp.updated_at,
              u.id AS user_id, u.first_name, u.last_name, u.email
       FROM spotlights sp
       JOIN users u ON u.id = sp.user_id
       WHERE u.chapter_id = $1
       ORDER BY sp.created_at DESC`,
      [chapterId]
    );
    return respondSuccess(res, 200, { data: result.rows });
  }

  if (req.method === 'POST' && (req.body || {}).action === 'update-status') {
    const { id, status, note } = req.body || {};
    if (!id || !STATUSES.includes(status)) {
      return respondError(res, 400, `status must be one of: ${STATUSES.join(', ')}`);
    }
    const existing = await pool.query(
      `SELECT sp.id, u.chapter_id FROM spotlights sp JOIN users u ON u.id = sp.user_id WHERE sp.id = $1`,
      [id]
    );
    if (!existing.rows[0]) return respondError(res, 404, 'Spotlight not found');
    if (!canActOnChapter(admin, existing.rows[0].chapter_id)) {
      return respondError(res, 403, 'You can only update spotlights in your own chapter');
    }
    await pool.query(
      `UPDATE spotlights SET status = $1, note = COALESCE($2, note), updated_at = CURRENT_TIMESTAMP WHERE id = $3`,
      [status, note ?? null, id]
    );
    return respondSuccess(res, 200, { id, status });
  }

  if (req.method === 'POST') {
    const { userId, note } = req.body || {};
    if (!userId) return respondError(res, 400, 'userId is required');

    const targetResult = await pool.query('SELECT chapter_id FROM users WHERE id = $1', [userId]);
    const target = targetResult.rows[0];
    if (!target) return respondError(res, 404, 'User not found');
    if (!canActOnChapter(admin, target.chapter_id)) {
      return respondError(res, 403, 'You can only spotlight members in your own chapter');
    }

    const spotlightId = uuidv4();
    await pool.query(
      `INSERT INTO spotlights (id, user_id, note, picked_by) VALUES ($1, $2, $3, $4)`,
      [spotlightId, userId, note || null, admin.id]
    );
    return respondSuccess(res, 201, { id: spotlightId, status: 'picked' });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
