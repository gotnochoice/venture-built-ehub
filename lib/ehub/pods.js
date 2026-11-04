const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { randomUUID: uuidv4 } = require('crypto');   // Node's built-in

// GET  /api/v1/pods                           - my own pod and podmates (any member)
// GET  /api/v1/pods?chapterId=...             - admin: every pod in a chapter, with member counts
// GET  /api/v1/pods?podId=...                 - admin: one pod's member list, for managing it
// POST /api/v1/pods {chapterId, name}         - admin: create a pod
// POST /api/v1/pods {action:'add-member', podId, userId}
// POST /api/v1/pods {action:'remove-member', podId, userId}
//
// Small peer groups (4-6), from the original spec's IA, never built.
// Admin-assigned for now; self-serve join can come later. The point is
// giving self-paced Club members a few specific people instead of a
// flat directory of everyone.
async function handle(req, res) {
  const pool = getPool();

  if (req.method === 'GET' && req.query.chapterId) {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;
    if (!canActOnChapter(admin, req.query.chapterId)) {
      return respondError(res, 403, 'You can only view pods in your own chapter');
    }
    const result = await pool.query(
      `SELECT p.id, p.name, p.created_at, COUNT(pm.id) AS member_count
       FROM pods p LEFT JOIN pod_members pm ON pm.pod_id = p.id
       WHERE p.chapter_id = $1
       GROUP BY p.id
       ORDER BY p.created_at DESC`,
      [req.query.chapterId]
    );
    return respondSuccess(res, 200, { data: result.rows });
  }

  if (req.method === 'GET' && req.query.podId) {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;

    const podResult = await pool.query('SELECT id, name, chapter_id FROM pods WHERE id = $1', [req.query.podId]);
    const pod = podResult.rows[0];
    if (!pod) return respondError(res, 404, 'Pod not found');
    if (!canActOnChapter(admin, pod.chapter_id)) {
      return respondError(res, 403, 'You can only manage pods in your own chapter');
    }

    const membersResult = await pool.query(
      `SELECT u.id, u.first_name, u.last_name, u.email
       FROM pod_members pm JOIN users u ON u.id = pm.user_id
       WHERE pm.pod_id = $1 ORDER BY u.first_name ASC`,
      [req.query.podId]
    );
    return respondSuccess(res, 200, { data: { id: pod.id, name: pod.name, members: membersResult.rows } });
  }

  if (req.method === 'GET') {
    const user = requireAuth(req, res);
    if (!user) return;

    const podResult = await pool.query(
      `SELECT p.id, p.name FROM pods p
       JOIN pod_members pm ON pm.pod_id = p.id
       WHERE pm.user_id = $1`,
      [user.id]
    );
    const pod = podResult.rows[0];
    if (!pod) return respondSuccess(res, 200, { data: null });

    const membersResult = await pool.query(
      `SELECT u.id, u.first_name, u.last_name, pr.what_building
       FROM pod_members pm
       JOIN users u ON u.id = pm.user_id
       LEFT JOIN profiles pr ON pr.user_id = u.id
       WHERE pm.pod_id = $1
       ORDER BY u.first_name ASC`,
      [pod.id]
    );
    return respondSuccess(res, 200, { data: { id: pod.id, name: pod.name, members: membersResult.rows } });
  }

  if (req.method === 'POST' && (req.body || {}).action === 'add-member') {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;
    const { podId, userId } = req.body || {};
    if (!podId || !userId) return respondError(res, 400, 'podId and userId are required');

    const podResult = await pool.query('SELECT chapter_id FROM pods WHERE id = $1', [podId]);
    const pod = podResult.rows[0];
    if (!pod) return respondError(res, 404, 'Pod not found');
    if (!canActOnChapter(admin, pod.chapter_id)) {
      return respondError(res, 403, 'You can only manage pods in your own chapter');
    }

    try {
      await pool.query('INSERT INTO pod_members (id, pod_id, user_id) VALUES ($1, $2, $3)', [uuidv4(), podId, userId]);
    } catch (err) {
      if (err.code === '23505') return respondError(res, 409, 'This member is already in this pod');
      throw err;
    }
    return respondSuccess(res, 201, { podId, userId });
  }

  if (req.method === 'POST' && (req.body || {}).action === 'remove-member') {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;
    const { podId, userId } = req.body || {};
    if (!podId || !userId) return respondError(res, 400, 'podId and userId are required');

    const podResult = await pool.query('SELECT chapter_id FROM pods WHERE id = $1', [podId]);
    const pod = podResult.rows[0];
    if (!pod) return respondError(res, 404, 'Pod not found');
    if (!canActOnChapter(admin, pod.chapter_id)) {
      return respondError(res, 403, 'You can only manage pods in your own chapter');
    }

    await pool.query('DELETE FROM pod_members WHERE pod_id = $1 AND user_id = $2', [podId, userId]);
    return respondSuccess(res, 200, { podId, userId });
  }

  if (req.method === 'POST') {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;
    const { chapterId, name } = req.body || {};
    if (!chapterId || !name) return respondError(res, 400, 'chapterId and name are required');
    if (!canActOnChapter(admin, chapterId)) {
      return respondError(res, 403, 'You can only create pods in your own chapter');
    }

    const podId = uuidv4();
    await pool.query('INSERT INTO pods (id, chapter_id, name) VALUES ($1, $2, $3)', [podId, chapterId, name]);
    return respondSuccess(res, 201, { id: podId, name });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
