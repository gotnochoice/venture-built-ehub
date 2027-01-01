const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole } = require('./access');
const { randomUUID: uuidv4 } = require('crypto');   // Node's built-in
const { hasColumns } = require('./schemaCheck');

// GET  /api/v1/learn                     - every module, in order, with its
//                                           resources + the caller's
//                                           completion status. Global, not
//                                           chapter-scoped - every chapter
//                                           sees the same free, self-paced
//                                           track, not gated like Curriculum.
// GET  /api/v1/learn?streak=1            - the caller's current day-streak
//                                           (Builder Log + module completions
//                                           + session check-ins, last 60 days)
// POST /api/v1/learn {moduleId, reflection}            - mark a module done
//                                           for yourself (self-reported,
//                                           idempotent - no admin review)
// POST /api/v1/learn {action:'create-module', ...}     - any chapter_admin or
//                                           super_admin: add a module, visible
//                                           to every chapter immediately
async function handle(req, res) {
  const pool = getPool();

  if (req.method === 'GET' && req.query.streak) {
    const user = requireAuth(req, res);
    if (!user) return;
    const { recordVisit, computeStreakDetail } = require('./streak');
    await recordVisit(pool, user.id);     // opening the dashboard is what keeps the streak going
    const { streak, forgivenLeft, atRisk } = await computeStreakDetail(pool, user.id);
    return respondSuccess(res, 200, { data: { streak, forgivenLeft, atRisk } });
  }

  if (req.method === 'GET') {
    const user = requireAuth(req, res);
    if (!user) return;

    const modulesResult = await pool.query(
      'SELECT id, module_number, title, description FROM learn_modules ORDER BY module_number ASC'
    );
    // Which videos and readings this member has marked as watched or read (needs database/migrations/resource_progress_v1.sql).
    const progressOn = await hasColumns(pool, 'resource_progress', ['user_id', 'resource_id']);
    const resourcesResult = await pool.query(
      `SELECT r.id, r.learn_module_id, r.title, r.description, r.resource_type, r.file_url
              ${progressOn ? ', EXISTS (SELECT 1 FROM resource_progress p WHERE p.resource_id = r.id AND p.user_id = $1) AS my_done' : ''}
       FROM resources r WHERE r.learn_module_id IS NOT NULL ORDER BY r.created_at ASC`,
      progressOn ? [user.id] : []
    );
    const completionsResult = await pool.query(
      'SELECT learn_module_id FROM learn_completions WHERE user_id = $1',
      [user.id]
    );
    const completedIds = new Set(completionsResult.rows.map(r => r.learn_module_id));
    // Placement is server-side now (needs database/migrations/learn_v2.sql): the level follows the member everywhere.
    const levelRow = (await hasColumns(pool, 'profiles', ['learn_level']))
      ? await pool.query('SELECT learn_level AS level, learn_placed_at AS placed_at FROM profiles WHERE user_id = $1', [user.id])
      : { rows: [] };

    const modules = modulesResult.rows.map(m => ({
      id: m.id,
      moduleNumber: m.module_number,
      title: m.title,
      description: m.description,
      resources: resourcesResult.rows
        .filter(r => r.learn_module_id === m.id)
        .map(r => ({ id: r.id, title: r.title, description: r.description, resourceType: r.resource_type, fileUrl: r.file_url, myDone: !!r.my_done })),
      completed: completedIds.has(m.id),
    }));
    return respondSuccess(res, 200, { data: modules, level: levelRow.rows[0]?.level ?? null, placedAt: levelRow.rows[0]?.placed_at ?? null });
  }

  // Placement check result: the level a member was placed at (chosen or one step down).
  if (req.method === 'POST' && (req.body || {}).action === 'place') {
    const user = requireAuth(req, res);
    if (!user) return;
    const level = String((req.body || {}).level || '').toLowerCase();
    if (!['beginner', 'intermediate', 'expert'].includes(level)) {
      return respondError(res, 400, 'Level must be beginner, intermediate or expert');
    }
    if (!(await hasColumns(pool, 'profiles', ['learn_level']))) {
      return respondError(res, 409, 'Placement needs database/migrations/learn_v2.sql to run.');
    }
    await pool.query(
      `UPDATE profiles SET learn_level = $2, learn_placed_at = NOW()${(await hasColumns(pool, 'profiles', ['updated_at'])) ? ', updated_at = NOW()' : ''} WHERE user_id = $1`,
      [user.id, level]
    );
    return respondSuccess(res, 200, { level });
  }

  // Moving up: the Hub verifies on the client that the modules up to the next tier are complete;
  // this endpoint only stores the new level (members are trusted for their own self-paced tier).
  if (req.method === 'POST' && (req.body || {}).action === 'promote') {
    const user = requireAuth(req, res);
    if (!user) return;
    const LEVELS = ['beginner', 'intermediate', 'expert'];
    const next = String((req.body || {}).to || '').toLowerCase();
    const current = (await pool.query('SELECT learn_level FROM profiles WHERE user_id = $1', [user.id])).rows[0]?.learn_level || 'beginner';
    if (!LEVELS.includes(next) || LEVELS.indexOf(next) !== LEVELS.indexOf(current) + 1) {
      return respondError(res, 409, `You move from ${current} to ${LEVELS[LEVELS.indexOf(current) + 1] ?? 'expert (already there)'}.`);
    }
    if (!(await hasColumns(pool, 'profiles', ['learn_level']))) {
      return respondError(res, 409, 'Placement needs database/migrations/learn_v2.sql to run.');
    }
    await pool.query('UPDATE profiles SET learn_level = $2, learn_placed_at = NOW() WHERE user_id = $1', [user.id, next]);
    try {
      await require('./push').notify(pool, [user.id], {
        title: `Level up — ${next[0].toUpperCase() + next.slice(1)}`,
        body: 'You completed every module up to this tier. New ground unlocked on Learn.',
        url: '/learn', tag: 'level', category: 'learning',
      });
    } catch (e) { /* alerts never block this */ }
    return respondSuccess(res, 200, { level: next });
  }

  if (req.method === 'POST' && (req.body || {}).action === 'create-module') {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;

    const { title, description, moduleNumber } = req.body || {};
    if (!title || moduleNumber === undefined || moduleNumber === null) {
      return respondError(res, 400, 'title and moduleNumber are required');
    }

    const id = uuidv4();
    await pool.query(
      'INSERT INTO learn_modules (id, module_number, title, description) VALUES ($1, $2, $3, $4)',
      [id, moduleNumber, title, description || null]
    );
    return respondSuccess(res, 201, { id, moduleNumber, title });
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

module.exports = { handle };
