const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { randomUUID: uuidv4 } = require('crypto');   // Node's built-in
const L = require('./lessons');

// GET  /api/v1/assignments?weekId=...    - list assignments for a week
// GET  /api/v1/assignments?cohortId=...  - every assignment across the whole cohort, with the
//                                           current user's own submission status on each - what
//                                           the dashboard and progress page use to figure out the
//                                           current week, the next thing due, and percent complete
//                                           without fetching all 12 weeks one at a time.
// POST /api/v1/assignments               - create an assignment for a week (chapter_admin of that chapter, or super_admin)
async function handle(req, res, { id }) {
  const pool = getPool();

  if (req.method === 'GET' && !id && req.query.cohortId && !req.query.class) {
    const user = requireAuth(req, res);
    if (!user) return;

    if (!['chapter_admin', 'super_admin'].includes(user.role)) {
      const membership = await pool.query(
        `SELECT 1 FROM memberships WHERE cohort_id = $1 AND user_id = $2 AND status = ANY($3)`,
        [req.query.cohortId, user.id, ['admitted', 'graduated']]
      );
      if (membership.rows.length === 0) {
        return respondError(res, 403, 'You are not a member of this cohort');
      }
    }

    const lessonCols = (await L.ready(pool)) ? ', a.kind, a.due_at, a.opens_at, s.is_late AS my_is_late' : '';
    const result = await pool.query(
      `SELECT a.id, a.title, a.brief, a.pitch_section,
              w.id AS week_id, w.week_number, w.title AS week_title,
              s.id AS my_submission_id, s.status AS my_submission_status${lessonCols}
       FROM assignments a
       JOIN weeks w ON w.id = a.week_id
       LEFT JOIN submissions s ON s.assignment_id = a.id AND s.submitted_by = $2
       WHERE w.cohort_id = $1
       ORDER BY w.week_number ASC, a.created_at ASC`,
      [req.query.cohortId, user.id]
    );
    return respondSuccess(res, 200, { data: result.rows });
  }

  // The Club class: every lesson and assignment of the member's Club cohort, as 9 modules (and, for older pages, grouped by
  // learning path stage), with their progress and what is still locked.
  if (req.method === 'GET' && req.query.class) {
    const viewer = requireAuth(req, res);
    if (!viewer) return;
    const isAdmin = ['chapter_admin', 'super_admin'].includes(viewer.role);
    let club = null;
    if (isAdmin && req.query.cohortId) club = (await pool.query(`SELECT id, name, chapter_id FROM cohorts WHERE id = $1 AND kind = 'club_track'`, [req.query.cohortId])).rows[0];
    else club = (await pool.query(
      `SELECT c.id, c.name, c.chapter_id FROM memberships m JOIN cohorts c ON c.id = m.cohort_id
        WHERE m.user_id = $1 AND m.status IN ('admitted', 'graduated') AND c.kind = 'club_track' ORDER BY m.created_at DESC LIMIT 1`, [viewer.id])).rows[0];
    if (!club) return respondSuccess(res, 200, { data: null });
    if (isAdmin && !canActOnChapter(viewer, club.chapter_id)) return respondError(res, 403, 'You can only view your own chapter');
    const stages = L.PATH_STAGES.map(([key, label]) => ({ key, label, lessons: [] }));
    const other = [];
    if (!(await L.ready(pool))) return respondSuccess(res, 200, { data: { cohort: { id: club.id, name: club.name }, stages, other, stats: { total: 0, done: 0, late: 0, next: null }, needsSetup: true } });
    const hasStage = await require('./schemaCheck').hasColumns(pool, 'assignments', ['path_stage']);
    // Every lesson and assignment, in course order, with this member's hand-in, marks and whether it is locked (clubGate.js).
    const rows = require('./clubGate').courseSort((await pool.query(
      `SELECT a.id, a.week_id, a.title, a.brief, COALESCE(a.kind, 'task') AS kind, a.created_at, a.watch_minutes, a.opens_at, a.due_at, ${hasStage ? 'a.path_stage' : 'NULL::text AS path_stage'},
              w.week_number, w.title AS week_title, w.prep_material,
              s.status AS my_status, s.is_late, s.score, s.updated_at AS handed_at,
              (SELECT rv.rubric_scores->>'mark' FROM reviews rv WHERE rv.submission_id = s.id AND rv.rubric_scores ? 'mark' ORDER BY rv.created_at DESC LIMIT 1) AS my_mark,
              (SELECT lo.first_opened_at FROM lesson_opens lo WHERE lo.assignment_id = a.id AND lo.user_id = $2) AS opened_at
         FROM assignments a JOIN weeks w ON w.id = a.week_id
         LEFT JOIN LATERAL (SELECT status, is_late, score, updated_at, id FROM submissions x WHERE x.assignment_id = a.id AND x.submitted_by = $2 ORDER BY x.created_at DESC LIMIT 1) s ON TRUE
        WHERE w.cohort_id = $1 ORDER BY w.week_number, (COALESCE(a.kind, 'task') <> 'lesson'), a.created_at`, [club.id, viewer.id])).rows);
    const { byId } = await require('./clubGate').clubLocks(pool, club.id, viewer.id, viewer.role);
    const now = Date.now();
    const shape = (r) => {
      const g = byId.get(r.id) || {};
      const status = r.my_status === 'approved' ? 'done' : r.my_status === 'needs_revision' ? 'sent_back' : r.my_status ? 'submitted'
        : (g.locked || (r.opens_at && new Date(r.opens_at).getTime() > now)) ? 'locked' : 'todo';
      return { id: r.id, kind: r.kind, weekId: r.week_id, weekNumber: r.week_number, title: r.title, brief: r.brief, minutes: r.watch_minutes || null,
        opensAt: r.opens_at, dueAt: r.due_at, openedAt: r.opened_at, score: r.score, mark: r.my_mark !== null && r.my_mark !== undefined ? Number(r.my_mark) : null,
        late: !!r.is_late, status, lockedBy: g.lockedBy || null, stage: r.path_stage };
    };
    const all = rows.map(shape);
    const lessonsAll = all.filter(l => l.kind === 'lesson');
    for (const l of lessonsAll) {
      const st = stages.find(x => x.key === l.stage);
      (st ? st.lessons : other).push(l);
    }
    stages.forEach(st => { st.total = st.lessons.length; st.done = st.lessons.filter(l => l.status === 'done').length; });

    // The 9 modules (the class's weeks): what each is about, its lessons and its assignment(s).
    const weeks = (await pool.query('SELECT id, week_number, title, prep_material FROM weeks WHERE cohort_id = $1 ORDER BY week_number', [club.id])).rows;
    const modules = weeks.map(w => {
      const items = all.filter(x => x.weekId === w.id);
      const lessons = items.filter(x => x.kind === 'lesson'), tasks = items.filter(x => x.kind !== 'lesson');
      const handed = (x) => ['done', 'submitted', 'sent_back'].includes(x.status);
      return { id: w.id, number: w.week_number, title: w.title, about: w.prep_material || null, stage: (lessons.find(l => l.stage) || {}).stage || null,
        lessons, assignments: tasks, total: items.length, done: items.filter(handed).length,
        locked: items.length > 0 && items.every(x => x.status === 'locked') };
    });
    const isOpen = (l) => l.status === 'todo' || l.status === 'sent_back';
    const next = all.find(isOpen) || null;
    return respondSuccess(res, 200, { data: { cohort: { id: club.id, name: club.name }, stages, other, modules,
      stats: { total: lessonsAll.length, done: lessonsAll.filter(l => l.status === 'done').length, late: lessonsAll.filter(l => l.late).length, next,
        assignments: all.filter(x => x.kind !== 'lesson').length, assignmentsDone: all.filter(x => x.kind !== 'lesson' && x.status === 'done').length } } });
  }

  if (req.method === 'GET' && !id) {
    const viewer = requireAuth(req, res);
    if (!viewer) return;
    const { weekId } = req.query;
    if (!weekId) return respondError(res, 400, 'weekId or cohortId is required');
    if (!['chapter_admin', 'super_admin'].includes(viewer.role)) {
      const wk = (await pool.query('SELECT cohort_id, week_number FROM weeks WHERE id = $1', [weekId])).rows[0];
      const gate = wk && await require('./cohortob').ideaGate(pool, viewer.id, wk.cohort_id, wk.week_number);
      if (gate) return res.status(403).json({ error: gate.message, ideaRequired: true });
    }
    const result = await pool.query(
      'SELECT * FROM assignments WHERE week_id = $1 ORDER BY created_at ASC',
      [weekId]
    );
    const isAdmin = ['chapter_admin', 'super_admin'].includes(viewer.role);
    return respondSuccess(res, 200, { data: result.rows.map(r => L.publicAssignment(r, { admin: isAdmin })) });
  }

  // Set a Club class up as the 9-module course (clubLessonsSeed.js): 3 video lessons per module, from what a startup is to
  // pitching. On a new class it adds the modules, lessons, "About this module" text and a suggested assignment per module.
  // On a class built with the first layout (Module 1 "Ideation") it also reorganises it: renames the modules, moves the
  // existing lessons to their new module and moves the team's own assignments and lessons along with their topic.
  // Nothing is deleted, and hand-ins, marks and points stay attached to their lesson. Safe to run again.
  if (req.method === 'POST' && !id && (req.body || {}).action === 'seed-club-class') {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;
    const co = (await pool.query(`SELECT id, chapter_id, kind FROM cohorts WHERE id = $1`, [req.body.cohortId])).rows[0];
    if (!co) return respondError(res, 404, 'Class not found');
    if (co.kind !== 'club_track') return respondError(res, 400, 'These starter lessons are for the Club.');
    if (!canActOnChapter(admin, co.chapter_id)) return respondError(res, 403, 'You can only change your own chapter');
    if (!(await L.ready(pool))) return respondError(res, 409, 'Video lessons are not switched on yet. Run the setup check on the admin Home and click Fix it for me.');
    const { LESSONS, WEEKS, ABOUT, TASKS, OLD_TO_NEW, OLD_LAYOUT_MARK } = require('./clubLessonsSeed');
    const hasStage = await require('./schemaCheck').hasColumns(pool, 'assignments', ['path_stage']);
    const seedTitles = new Set(LESSONS.map(l => l.title.trim().toLowerCase()));
    const reorganise = !!(await pool.query(
      `SELECT 1 FROM assignments a JOIN weeks w ON w.id = a.week_id WHERE w.cohort_id = $1 AND w.week_number = 1 AND lower(a.title) = lower($2) LIMIT 1`,
      [co.id, OLD_LAYOUT_MARK])).rows[0];

    // The 9 modules. New ones get their title; on a reorganise every module is renamed to the new layout.
    const weekId = {}; const fresh = new Set();
    for (const [n, label] of WEEKS) {
      const have = (await pool.query('SELECT id, title FROM weeks WHERE cohort_id = $1 AND week_number = $2', [co.id, n])).rows[0];
      if (have) { weekId[n] = have.id; if (reorganise && have.title !== label) await pool.query('UPDATE weeks SET title = $2 WHERE id = $1', [have.id, label]); }
      else { weekId[n] = (await pool.query(`INSERT INTO weeks (cohort_id, week_number, title, format) VALUES ($1, $2, $3, 'webinar') RETURNING id`, [co.id, n, label])).rows[0].id; fresh.add(n); }
    }

    // The team's own assignments and lessons move with their topic (only once, when the old layout is found).
    let movedOwn = 0;
    if (reorganise) {
      const own = (await pool.query(
        `SELECT a.id, a.title, w.week_number FROM assignments a JOIN weeks w ON w.id = a.week_id WHERE w.cohort_id = $1`, [co.id])).rows
        .filter(r => !seedTitles.has(String(r.title).trim().toLowerCase()));
      for (const r of own) {
        const to = OLD_TO_NEW[r.week_number];
        if (to && to !== r.week_number && weekId[to]) { await pool.query('UPDATE assignments SET week_id = $2 WHERE id = $1', [r.id, weekId[to]]); movedOwn++; }
      }
    }

    // The course lessons: move the ones already there to their module, add the missing ones.
    let added = 0, moved = 0, skipped = 0;
    for (const l of LESSONS) {
      const wid = weekId[l.week];
      const have = (await pool.query(
        `SELECT a.id, a.week_id FROM assignments a JOIN weeks w ON w.id = a.week_id WHERE w.cohort_id = $1 AND lower(a.title) = lower($2) ORDER BY a.created_at LIMIT 1`,
        [co.id, l.title])).rows[0];
      if (have) {
        if (have.week_id !== wid) { await pool.query('UPDATE assignments SET week_id = $2 WHERE id = $1', [have.id, wid]); moved++; } else skipped++;
        if (hasStage) await pool.query('UPDATE assignments SET path_stage = $2 WHERE id = $1', [have.id, l.stage]);
        continue;
      }
      const { fields, error } = L.cleanLesson({ videoUrl: l.videoUrl, questions: l.questions, watchMinutes: l.minutes, minWords: 50, passMark: 60, autoMark: true });
      if (error) return respondError(res, 500, `A starter lesson is invalid (${l.title}): ${error}`);
      const id2 = uuidv4();
      await pool.query(
        `INSERT INTO assignments (id, week_id, title, brief, kind, video_url, watch_minutes, questions, min_words, pass_mark, auto_mark, opens_at, due_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13)`,
        [id2, wid, l.title, l.brief, fields.kind, fields.video_url, fields.watch_minutes, fields.questions, fields.min_words, fields.pass_mark, fields.auto_mark, null, null]);
      if (hasStage) await pool.query('UPDATE assignments SET path_stage = $2 WHERE id = $1', [id2, l.stage]);
      added++;
    }

    // "About this module": filled in where the team has not written one. A module with its own text keeps it.
    const aboutKept = [];
    for (const [n] of WEEKS) {
      const w = (await pool.query('SELECT prep_material FROM weeks WHERE id = $1', [weekId[n]])).rows[0];
      if (!w || !String(w.prep_material || '').trim()) await pool.query('UPDATE weeks SET prep_material = $2 WHERE id = $1', [weekId[n], ABOUT[n]]);
      else if (reorganise) aboutKept.push(n);
    }

    // A suggested assignment for each module that has none.
    let tasksAdded = 0;
    for (const [n] of WEEKS) {
      const any = (await pool.query(`SELECT 1 FROM assignments WHERE week_id = $1 AND COALESCE(kind, 'task') <> 'lesson' LIMIT 1`, [weekId[n]])).rows[0];
      if (any || !TASKS[n]) continue;
      await pool.query('INSERT INTO assignments (id, week_id, title, brief) VALUES ($1, $2, $3, $4)', [uuidv4(), weekId[n], TASKS[n][0], TASKS[n][1]]);
      tasksAdded++;
    }
    return respondSuccess(res, 200, { ok: true, reorganised: reorganise, added, moved, skipped, movedOwn, tasksAdded, aboutKept, total: LESSONS.length });
  }

  // ---- Admin: give everyone extra time ----
  // POST {action:'extend-deadlines', cohortId, fromWeek, toWeek, dueAt}
  // Sets the due date of every assignment and lesson in those weeks to dueAt (only ever later, never earlier), so members can
  // hand in what is pending. Lateness is measured against the due date, so anything handed in by then counts as on time.
  if (req.method === 'POST' && !id && (req.body || {}).action === 'extend-deadlines') {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;
    const b = req.body || {};
    const co = (await pool.query('SELECT id, chapter_id FROM cohorts WHERE id = $1', [b.cohortId])).rows[0];
    if (!co) return respondError(res, 404, 'Cohort not found');
    if (!canActOnChapter(admin, co.chapter_id)) return respondError(res, 403, 'You can only change your own chapter');
    const from = parseInt(b.fromWeek, 10), to = parseInt(b.toWeek, 10);
    if (!(from >= 1 && to >= from && to <= 99)) return respondError(res, 400, 'Pick the weeks, for example 1 to 4.');
    const due = new Date(b.dueAt);
    if (isNaN(due)) return respondError(res, 400, 'Pick the new deadline.');
    if (due.getTime() < Date.now()) return respondError(res, 400, 'The new deadline has to be in the future.');
    const r = await pool.query(
      `UPDATE assignments a SET due_at = $1
         FROM weeks w
        WHERE w.id = a.week_id AND w.cohort_id = $2 AND w.week_number BETWEEN $3 AND $4
          AND COALESCE(a.due_at, (SELECT MAX(x.starts_at) FROM sessions x WHERE x.week_id = a.week_id) + INTERVAL '7 days', '-infinity'::timestamp) < $1
        RETURNING a.id`, [due.toISOString(), co.id, from, to]);
    return respondSuccess(res, 200, { ok: true, changed: r.rows.length });
  }

  // ---- Admin: edit or remove an assignment ----
  // POST {action:'update', id, title?, brief?, pitchSection?, templateUrl?, weekId?, dueAt?, opensAt?}
  // POST {action:'delete', id, confirm?}   - asks for confirm:true when students have already handed something in
  if (req.method === 'POST' && !id && ['update', 'delete'].includes((req.body || {}).action)) {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;
    const b = req.body || {};
    if (!/^[0-9a-f-]{36}$/i.test(String(b.id || ''))) return respondError(res, 400, 'Which assignment?');
    const a = (await pool.query(
      `SELECT a.*, w.cohort_id, c.chapter_id FROM assignments a JOIN weeks w ON w.id = a.week_id JOIN cohorts c ON c.id = w.cohort_id WHERE a.id = $1`, [b.id])).rows[0];
    if (!a) return respondError(res, 404, 'Assignment not found');
    if (!canActOnChapter(admin, a.chapter_id)) return respondError(res, 403, 'You can only change assignments in your own chapter');
    if (b.action === 'delete') {
      const handed = Number((await pool.query('SELECT COUNT(*)::int AS n FROM submissions WHERE assignment_id = $1', [a.id])).rows[0].n);
      if (handed && b.confirm !== true) return respondError(res, 409, `${handed} ${handed === 1 ? 'student has' : 'students have'} already handed something in. Removing this assignment deletes ${handed === 1 ? 'it' : 'them'} too.`);
      await pool.query('DELETE FROM assignments WHERE id = $1', [a.id]);
      return respondSuccess(res, 200, { ok: true });
    }
    const sets = [], params = [];
    const put = (col, val) => { params.push(val); sets.push(`${col} = $${params.length}`); };
    if ('title' in b) { const t = String(b.title || '').trim(); if (!t) return respondError(res, 400, 'An assignment needs a title.'); if (t.length > 250) return respondError(res, 400, 'Keep the title under 250 characters.'); put('title', t); }
    if ('brief' in b) { const t = String(b.brief || '').trim(); if (t.length > 8000) return respondError(res, 400, 'Keep the brief under 8000 characters.'); put('brief', t || null); }
    if ('pitchSection' in b) { const t = String(b.pitchSection || '').trim(); if (t.length > 100) return respondError(res, 400, 'Keep the pitch section short.'); put('pitch_section', t || null); }
    if ('templateUrl' in b) { const t = String(b.templateUrl || '').trim(); if (t && (!/^https?:\/\/[^\s<>"']+$/i.test(t) || t.length > 500)) return respondError(res, 400, 'That template link does not look right. It should start with https://'); put('template_url', t || null); }
    if ('weekId' in b && b.weekId !== a.week_id) {
      if (!/^[0-9a-f-]{36}$/i.test(String(b.weekId || ''))) return respondError(res, 400, 'Which week?');
      const target = (await pool.query('SELECT id FROM weeks WHERE id = $1 AND cohort_id = $2', [b.weekId, a.cohort_id])).rows[0];
      if (!target) return respondError(res, 400, "That week is not in this assignment's cohort.");
      put('week_id', target.id);
    }
    if (a.kind === 'lesson' && (await L.ready(pool))) {
      for (const [key, col, label] of [['dueAt', 'due_at', 'due date'], ['opensAt', 'opens_at', 'opening date']]) {
        if (!(key in b)) continue;
        if (!b[key]) { put(col, null); continue; }
        const d = new Date(b[key]); if (isNaN(d)) return respondError(res, 400, `That ${label} is not valid.`); put(col, d.toISOString());
      }
    }
    if (!sets.length) return respondError(res, 400, 'Nothing to change.');
    params.push(a.id);
    const r = await pool.query(`UPDATE assignments SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING id, title, brief, pitch_section, template_url, week_id`, params);
    return respondSuccess(res, 200, { data: r.rows[0] });
  }

  if (req.method === 'POST' && !id) {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;

    const { weekId, title, brief, templateUrl, pitchSection } = req.body || {};
    if (!weekId || !title) return respondError(res, 400, 'weekId and title are required');

    const weekResult = await pool.query(
      `SELECT w.id, w.cohort_id, c.chapter_id FROM weeks w JOIN cohorts c ON c.id = w.cohort_id WHERE w.id = $1`,
      [weekId]
    );
    const week = weekResult.rows[0];
    if (!week) return respondError(res, 404, 'Week not found');
    if (!canActOnChapter(admin, week.chapter_id)) {
      return respondError(res, 403, 'You can only add assignments in your own chapter');
    }

    const assignmentId = uuidv4();
    let announceBrief = brief;
    if ((req.body || {}).kind === 'lesson') {
      // A video lesson: a video, questions and a summary, with an opening and a due date.
      if (!(await L.ready(pool))) return respondError(res, 409, 'Video lessons are not switched on yet. Run the setup check on the admin Home and click Fix it for me.');
      const { fields, error } = L.cleanLesson(req.body);
      if (error) return respondError(res, 400, error);
      await pool.query(
        `INSERT INTO assignments (id, week_id, title, brief, kind, video_url, watch_minutes, questions, min_words, pass_mark, auto_mark, opens_at, due_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13)`,
        [assignmentId, weekId, title, brief || null, fields.kind, fields.video_url, fields.watch_minutes, fields.questions, fields.min_words, fields.pass_mark, fields.auto_mark, fields.opens_at, fields.due_at])
      // The Club learning path stage (optional; needs database/migrations/club_path_v1.sql).
      const stage = L.PATH_STAGES.find(x => x[0] === (req.body || {}).pathStage);
      if (stage && (await require('./schemaCheck').hasColumns(pool, 'assignments', ['path_stage']))) await pool.query('UPDATE assignments SET path_stage = $2 WHERE id = $1', [assignmentId, stage[0]]);;
      announceBrief = `Video lesson: watch, answer the questions and write your summary.${fields.due_at ? ' Due ' + new Date(fields.due_at).toLocaleString('en-NG', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Lagos' }) + '.' : ''}`;
    } else {
      await pool.query(
        `INSERT INTO assignments (id, week_id, title, brief, template_url, pitch_section)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [assignmentId, weekId, title, brief || null, templateUrl || null, pitchSection || null]
      );
    }

    await require('./updates').postUpdate(pool, { type: 'assignment', refId: assignmentId, chapterId: week.chapter_id, cohortId: week.cohort_id, audience: 'cohort', authorId: admin.id,
      data: { title, brief: announceBrief } });

    return respondSuccess(res, 201, { id: assignmentId, weekId, title });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
