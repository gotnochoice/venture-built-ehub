const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { v4: uuidv4 } = require('uuid');

// GET  /api/v1/learn                     - ordered modules + their resources
//                                           + the caller's completion status,
//                                           open to anyone with a chapter -
//                                           this is the free, self-paced
//                                           track, not gated like Curriculum.
// GET  /api/v1/learn?streak=1            - the caller's current day-streak
//                                           (Builder Log + module completions
//                                           + session check-ins, last 60 days)
// POST /api/v1/learn {moduleId, reflection}            - mark a module done
//                                           for yourself (self-reported,
//                                           idempotent - no admin review)
// POST /api/v1/learn {action:'create-module', ...}     - admin: add a module
async function handle(req, res) {
  const pool = getPool();

  if (req.method === 'GET' && req.query.streak) {
    const user = requireAuth(req, res);
    if (!user) return;
    const streak = await computeStreak(pool, user.id);
    return respondSuccess(res, 200, { data: { streak } });
  }

  if (req.method === 'GET') {
    const user = requireAuth(req, res);
    if (!user) return;

    // Admins managing a chapter pass chapterId explicitly (a
    // super_admin has no chapter of their own to default to); every
    // other caller just gets their own chapter's modules.
    const isAdmin = ['chapter_admin', 'super_admin'].includes(user.role);
    const targetChapterId = isAdmin && req.query.chapterId ? req.query.chapterId : user.chapterId;
    if (isAdmin && req.query.chapterId && !canActOnChapter(user, req.query.chapterId)) {
      return respondError(res, 403, 'You can only view modules in your own chapter');
    }
    if (!targetChapterId) return respondSuccess(res, 200, { data: [] });

    const modulesResult = await pool.query(
      `SELECT id, module_number, title, description FROM learn_modules
       WHERE chapter_id = $1 ORDER BY module_number ASC`,
      [targetChapterId]
    );
    const resourcesResult = await pool.query(
      `SELECT id, learn_module_id, title, resource_type, file_url FROM resources
       WHERE chapter_id = $1 AND learn_module_id IS NOT NULL ORDER BY created_at ASC`,
      [targetChapterId]
    );
    const completionsResult = await pool.query(
      'SELECT learn_module_id FROM learn_completions WHERE user_id = $1',
      [user.id]
    );
    const completedIds = new Set(completionsResult.rows.map(r => r.learn_module_id));

    const modules = modulesResult.rows.map(m => ({
      id: m.id,
      moduleNumber: m.module_number,
      title: m.title,
      description: m.description,
      resources: resourcesResult.rows
        .filter(r => r.learn_module_id === m.id)
        .map(r => ({ id: r.id, title: r.title, resourceType: r.resource_type, fileUrl: r.file_url })),
      completed: completedIds.has(m.id),
    }));
    return respondSuccess(res, 200, { data: modules });
  }

  if (req.method === 'POST' && (req.body || {}).action === 'create-module') {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;

    const { title, description, moduleNumber, chapterId } = req.body || {};
    if (!title || moduleNumber === undefined || moduleNumber === null) {
      return respondError(res, 400, 'title and moduleNumber are required');
    }
    const targetChapterId = admin.role === 'super_admin' ? chapterId : admin.chapterId;
    if (!targetChapterId) return respondError(res, 400, 'chapterId is required');
    if (!canActOnChapter(admin, targetChapterId)) {
      return respondError(res, 403, 'You can only add modules to your own chapter');
    }

    const id = uuidv4();
    await pool.query(
      'INSERT INTO learn_modules (id, chapter_id, module_number, title, description) VALUES ($1, $2, $3, $4, $5)',
      [id, targetChapterId, moduleNumber, title, description || null]
    );
    return respondSuccess(res, 201, { id, chapterId: targetChapterId, moduleNumber, title });
  }

  if (req.method === 'POST') {
    const user = requireAuth(req, res);
    if (!user) return;

    const { moduleId, reflection } = req.body || {};
    if (!moduleId) return respondError(res, 400, 'moduleId is required');

    const id = uuidv4();
    await pool.query(
      `INSERT INTO learn_completions (id, user_id, learn_module_id, reflection) VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, learn_module_id) DO NOTHING`,
      [id, user.id, moduleId, reflection || null]
    );
    return respondSuccess(res, 201, { moduleId });
  }

  return respondError(res, 404, 'Not found');
}

// A streak counts consecutive calendar days, ending today or
// yesterday, with at least one of: a Builder Log entry, a self-marked
// module completion, or a session check-in. Starting from yesterday
// when today has nothing yet (rather than zeroing out immediately) -
// the day isn't over, so showing "0" the moment you wake up would be
// wrong and discouraging.
async function computeStreak(pool, userId) {
  const result = await pool.query(
    `SELECT DISTINCT DATE(created_at) AS d FROM (
       SELECT created_at FROM builder_log_entries WHERE user_id = $1
       UNION ALL
       SELECT created_at FROM learn_completions WHERE user_id = $1
       UNION ALL
       SELECT checked_in_at AS created_at FROM attendance WHERE user_id = $1
     ) activity
     WHERE created_at >= NOW() - INTERVAL '60 days'
     ORDER BY d DESC`,
    [userId]
  );
  const activeDates = new Set(result.rows.map(r => new Date(r.d).toISOString().slice(0, 10)));

  let streak = 0;
  const cursor = new Date();
  if (!activeDates.has(cursor.toISOString().slice(0, 10))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (activeDates.has(cursor.toISOString().slice(0, 10))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

module.exports = { handle };
