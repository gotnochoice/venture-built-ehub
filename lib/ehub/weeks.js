const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { suggestFor, weekTerms, score: fitScore } = require('./prepMatch');

// GET /api/v1/weeks?cohortId=...  - the 12-week roadmap for a cohort
// GET /api/v1/weeks?id=...        - a single week's detail (prep material, etc.)
//
// Deliberately a query param rather than a /:id path segment - a
// deployed instance of this app was observed never invoking this
// function at all for URL shapes with anything past the resource
// name in the path (Vercel's routing swallowed it before our code
// ever ran), so every lookup here travels as a query string instead.
async function handle(req, res) {
  const pool = getPool();
  const { id } = req.query;

  // ---- Admin: prep resources ----
  // GET  ?suggest=1&cohortId=...   per week: what is attached now + the best matches from the library, plus the whole library
  // POST {action:'add-resources', weekId, resourceIds[]}  /  {action:'remove-resource', weekId, resourceId}
  if (req.query.suggest || req.method === 'POST') {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;
    return prepAdmin(req, res, pool, admin);
  }

  if (req.method === 'GET' && !id) {
    const user = requireAuth(req, res);
    if (!user) return;
    const { cohortId } = req.query;
    if (!cohortId) return respondError(res, 400, 'cohortId is required');

    if (!['chapter_admin', 'super_admin'].includes(user.role)) {
      const membership = await pool.query(
        `SELECT 1 FROM memberships WHERE cohort_id = $1 AND user_id = $2 AND status = ANY($3)`,
        [cohortId, user.id, ['admitted', 'graduated']]
      );
      if (membership.rows.length === 0) {
        return respondError(res, 403, 'You are not a member of this cohort');
      }
    }

    // Each week also says how many things it holds and how many are done by me (for the progress header and the
    // roadmap ticks), plus when its first live session is.
    const result = await pool.query(
      `SELECT w.id, w.cohort_id, w.week_number, w.title, w.format, w.prep_material, w.created_at,
              (SELECT COUNT(*)::int FROM assignments a WHERE a.week_id = w.id) AS items_total,
              (SELECT COUNT(*)::int FROM assignments a JOIN submissions s ON s.assignment_id = a.id AND s.submitted_by = $2
                WHERE a.week_id = w.id AND s.status = 'approved') AS items_done,
              (SELECT MIN(se.starts_at) FROM sessions se WHERE se.week_id = w.id) AS first_session_at
       FROM weeks w WHERE w.cohort_id = $1 ORDER BY w.week_number ASC`,
      [cohortId, user.id]
    );
    return respondSuccess(res, 200, { data: result.rows });
  }

  if (req.method === 'GET' && id) {
    const user = requireAuth(req, res);
    if (!user) return;
    const result = await pool.query('SELECT * FROM weeks WHERE id = $1', [id]);
    const week = result.rows[0];
    if (!week) return respondError(res, 404, 'Week not found');
    if (!['chapter_admin', 'super_admin'].includes(user.role)) {
      const gate = await require('./cohortob').ideaGate(pool, user.id, week.cohort_id, week.week_number);
      if (gate) return res.status(403).json({ error: gate.message, ideaRequired: true });
    }

    // Left-joined so an assignment with no submission from this user
    // still comes back (my_submission_* is just null).
    // The lateral join grabs only the single most recent review per
    // submission (a resubmission can rack up more than one over time),
    // so students see the feedback that applies to their current
    // status instead of a stale earlier round.
    const lessonsOn = await require('./lessons').ready(pool);
    const assignments = await pool.query(
      `SELECT a.*, s.id AS my_submission_id, s.status AS my_submission_status,
              s.content AS my_submission_content, s.file_url AS my_submission_file_url,
              ${lessonsOn ? 's.answers AS my_submission_answers, s.score AS my_score, s.is_late AS my_is_late, s.auto_marked AS my_auto_marked, (SELECT first_opened_at FROM lesson_opens lo WHERE lo.assignment_id = a.id AND lo.user_id = $2) AS my_opened_at,' : ''}
              r.comment AS my_review_comment, r.rubric_scores AS my_review_rubric
       FROM assignments a
       LEFT JOIN submissions s ON s.assignment_id = a.id AND s.submitted_by = $2
       LEFT JOIN LATERAL (
         SELECT comment, rubric_scores FROM reviews
         WHERE submission_id = s.id ORDER BY created_at DESC LIMIT 1
       ) r ON s.id IS NOT NULL
       WHERE a.week_id = $1`,
      [id, user.id]
    );
    // Left-joined so a session with no RSVP from this user still comes
    // back (my_rsvp_status is just null), instead of being left out.
    const sessions = await pool.query(
      `SELECT s.*, r.status AS my_rsvp_status
       FROM sessions s
       LEFT JOIN rsvps r ON r.session_id = s.id AND r.user_id = $2
       WHERE s.week_id = $1
       ORDER BY s.starts_at ASC`,
      [id, user.id]
    );

    // Prep resources picked from the library for this week (needs backend/prep_v1.sql).
    let prepResources = [];
    try {
      prepResources = (await pool.query(
        `SELECT r.id, r.title, r.description, r.resource_type, r.file_url, r.category FROM week_resources wr JOIN resources r ON r.id = wr.resource_id
         WHERE wr.week_id = $1 ORDER BY wr.position ASC, wr.created_at ASC`, [id])).rows;
    } catch (e) { /* table not there yet */ }

    return respondSuccess(res, 200, { data: { ...week, resources: prepResources, assignments: assignments.rows.map(a => require('./lessons').publicAssignment(a.kind === 'lesson' && a.my_submission_answers && a.my_submission_answers.answers ? { ...a, my_review: require('./lessons').review(a, a.my_submission_answers.answers) } : a, { admin: ['chapter_admin', 'super_admin'].includes(user.role) })), sessions: sessions.rows } });
  }

  return respondError(res, 404, 'Not found');
}

const MAX_PREP = 8;
async function prepReady(pool) { try { await pool.query('SELECT 1 FROM week_resources LIMIT 1'); return true; } catch (e) { return false; } }
const NOT_READY = 'Prep resources are not switched on yet. Run prep_v1.sql in Supabase (the all-in-one file has it).';

async function libraryFor(pool, chapterId) {
  return (await pool.query(
    `SELECT r.id, r.title, r.description, r.resource_type, r.category, r.file_url, m.title AS module_title
     FROM resources r LEFT JOIN learn_modules m ON m.id = r.learn_module_id
     WHERE r.chapter_id = $1 OR r.learn_module_id IS NOT NULL ORDER BY r.title ASC LIMIT 1500`, [chapterId])).rows;
}

async function prepAdmin(req, res, pool, admin) {
  if (!(await prepReady(pool))) return respondError(res, 503, NOT_READY);
  if (req.method === 'GET') {
    if (!/^[0-9a-f-]{36}$/i.test(String(req.query.cohortId || ''))) return respondError(res, 400, 'cohortId is required');
    const cohort = (await pool.query('SELECT id, chapter_id FROM cohorts WHERE id = $1', [req.query.cohortId])).rows[0];
    if (!cohort) return respondError(res, 404, 'Cohort not found');
    if (!canActOnChapter(admin, cohort.chapter_id)) return respondError(res, 403, 'You can only use your own chapter');
    const weeks = (await pool.query('SELECT id, week_number, title FROM weeks WHERE cohort_id = $1 ORDER BY week_number', [cohort.id])).rows;
    const lib = await libraryFor(pool, cohort.chapter_id);
    const att = (await pool.query(
      `SELECT wr.week_id, wr.resource_id FROM week_resources wr JOIN weeks w ON w.id = wr.week_id WHERE w.cohort_id = $1 ORDER BY wr.position, wr.created_at`, [cohort.id])).rows;
    const byId = new Map(lib.map(r => [r.id, r]));
    const slim = (r) => ({ id: r.id, title: r.title, type: r.resource_type, category: r.category || null });
    const data = weeks.map(w => {
      const attachedIds = att.filter(a => a.week_id === w.id).map(a => a.resource_id);
      return { weekId: w.id, weekNumber: w.week_number, title: w.title,
        attached: attachedIds.map(i => byId.get(i)).filter(Boolean).map(slim),
        picks: suggestFor(w.title, lib, { exclude: new Set(attachedIds) }).map(r => ({ ...slim(r), score: r.score })) };
    });
    // The library in the order of the plan: each resource sits under the week it fits best (Week 1 first), best fit first,
    // then everything that fits no week (A to Z). The admin drop-down uses this order.
    const terms = weeks.map(w => ({ n: w.week_number, t: weekTerms(w.title) }));
    const ordered = lib.map(r => {
      let best = null;
      for (const x of terms) { const sc = fitScore(x.t, r).score; if (sc >= 3.5 && (!best || sc > best.s)) best = { n: x.n, s: sc }; }
      return { ...slim(r), week: best ? best.n : null, fit: best ? best.s : 0 };
    }).sort((a, b) => (a.week === null) - (b.week === null) || (a.week || 0) - (b.week || 0) || b.fit - a.fit || String(a.title).localeCompare(String(b.title)));
    return respondSuccess(res, 200, { data, library: ordered });
  }
  if (req.method !== 'POST') return respondError(res, 404, 'Not found');
  const b = req.body || {};
  if (!/^[0-9a-f-]{36}$/i.test(String(b.weekId || ''))) return respondError(res, 400, 'Not a week.');
  const week = (await pool.query('SELECT w.id, c.chapter_id FROM weeks w JOIN cohorts c ON c.id = w.cohort_id WHERE w.id = $1', [b.weekId])).rows[0];
  if (!week) return respondError(res, 404, 'Week not found');
  if (!canActOnChapter(admin, week.chapter_id)) return respondError(res, 403, 'You can only use your own chapter');
  if (b.action === 'add-resources') {
    const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const ids = [...new Set((Array.isArray(b.resourceIds) ? b.resourceIds : []).filter(x => typeof x === 'string' && UUID.test(x)))].slice(0, MAX_PREP);
    if (!ids.length) return respondError(res, 400, 'Pick at least one resource.');
    const valid = (await pool.query('SELECT id FROM resources WHERE id = ANY($1::uuid[]) AND (chapter_id = $2 OR learn_module_id IS NOT NULL)', [ids, week.chapter_id])).rows.map(r => r.id);
    const have = Number((await pool.query('SELECT COUNT(*)::int AS n FROM week_resources WHERE week_id = $1', [week.id])).rows[0].n);
    if (have + valid.length > MAX_PREP * 2) return respondError(res, 400, `A week can hold up to ${MAX_PREP * 2} prep resources.`);
    let pos = have;
    for (const rid of valid) await pool.query('INSERT INTO week_resources (week_id, resource_id, position, added_by) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING', [week.id, rid, pos++, admin.id]);
    return respondSuccess(res, 200, { ok: true, added: valid.length });
  }
  if (b.action === 'remove-resource') {
    if (!/^[0-9a-f-]{36}$/i.test(String(b.resourceId || ''))) return respondError(res, 400, 'Not a resource.');
    await pool.query('DELETE FROM week_resources WHERE week_id = $1 AND resource_id = $2', [week.id, b.resourceId]);
    return respondSuccess(res, 200, { ok: true });
  }
  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
