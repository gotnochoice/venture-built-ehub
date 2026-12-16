const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { suggestFor, fitWeeks, focusFor } = require('./prepMatch');
const { hasColumns } = require('./schemaCheck');
const { CARD, WEIGHTS, cardFor, validCard, cardPoints, weekScoreFor } = require('./scoring');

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

  // ---- Admin: private notes for each week (never sent to members) ----
  // GET  ?notes=1&cohortId=...             every week's notes in the cohort
  // POST {action:'save-notes', weekId, body}   save (an empty note removes it)
  // GET  ?membernotes=1&cohortId=...&weekId=...   every member's note for one week (and whether they attended)
  // GET  ?membernotes=1&cohortId=...&userId=...   one member's notes across all the weeks
  // POST {action:'save-member-note', weekId, userId, body}
  // POST {action:'tick-member', weekId, userId, field:'strategy', value:true|false}   the strategy-session tick the leaderboard counts
  // POST {action:'score-card', weekId, userId, kind:'pitch'|'qa', scores:[4 whole numbers 1-5] | null}   a scoring card (from week 2); null clears it
  if (req.query.notes || req.query.membernotes || (req.method === 'POST' && ['save-notes', 'save-member-note', 'tick-member', 'score-card'].includes((req.body || {}).action))) {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;
    return notesAdmin(req, res, pool, admin);
  }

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
      `SELECT a.*, COALESCE(a.due_at, (SELECT MAX(x.starts_at) FROM sessions x WHERE x.week_id = a.week_id) + INTERVAL '7 days') AS due_effective,
              s.id AS my_submission_id, s.status AS my_submission_status,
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

    // Prep resources picked from the library for this week (needs database/migrations/prep_v1.sql).
    let prepResources = [];
    try {
      const sel = (done) => `SELECT r.id, r.title, r.description, r.resource_type, r.file_url, r.category${done ? ', EXISTS (SELECT 1 FROM resource_progress p WHERE p.resource_id = r.id AND p.user_id = $2) AS my_done' : ''}
         FROM week_resources wr JOIN resources r ON r.id = wr.resource_id WHERE wr.week_id = $1 ORDER BY wr.position ASC, wr.created_at ASC`;
      try { prepResources = (await pool.query(sel(true), [id, user.id])).rows; }
      catch (e) { prepResources = (await pool.query(sel(false), [id])).rows; }   // marking-as-done is not switched on yet
    } catch (e) { /* table not there yet */ }

    // The Club class runs in order (clubGate.js): a locked lesson still shows its title, what it is about and how long it
    // is, but not its video or questions; a locked assignment says what to finish first.
    const cohortKind = (await pool.query('SELECT kind FROM cohorts WHERE id = $1', [week.cohort_id])).rows[0];
    if (cohortKind && cohortKind.kind === 'club_track' && !['chapter_admin', 'super_admin'].includes(user.role)) {
      const { byId } = await require('./clubGate').clubLocks(pool, week.cohort_id, user.id, user.role);
      for (const a of assignments.rows) {
        const g = byId.get(a.id);
        if (g && g.locked) { a.locked = true; a.locked_by = g.lockedBy; a.video_url = null; a.questions = []; }
      }
    }

    let myWeekScore = null;
    try { myWeekScore = await weekScoreFor(pool, week.id, user.id); } catch (e) { /* not available yet */ }
    return respondSuccess(res, 200, { data: { ...week, resources: prepResources, my_week_score: myWeekScore, assignments: assignments.rows.map(a => require('./lessons').publicAssignment(a.kind === 'lesson' && a.my_submission_answers && a.my_submission_answers.answers ? { ...a, my_review: require('./lessons').review(a, a.my_submission_answers.answers) } : a, { admin: ['chapter_admin', 'super_admin'].includes(user.role) })), sessions: sessions.rows } });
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

async function memberNotesAdmin(req, res, pool, admin) {
  if (!(await hasColumns(pool, 'member_week_notes', ['week_id', 'user_id', 'body', 'strategy_done', 'pitch_card', 'qa_card']))) return respondError(res, 503, 'Member notes are not switched on yet. Run database/migrations/member_week_notes_v1.sql in Supabase (Home, Setup check, Fix it for me).');
  const UUID = /^[0-9a-f-]{36}$/i;
  const inCohort = `SELECT u.id, u.first_name, u.last_name, u.email FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.cohort_id = $1 AND m.status IN ('admitted', 'graduated')`;
  if (req.method === 'POST') {
    const b = req.body || {};
    if (!UUID.test(String(b.weekId || '')) || !UUID.test(String(b.userId || ''))) return respondError(res, 400, 'Which week and which person?');
    const week = (await pool.query('SELECT w.id, w.cohort_id, c.chapter_id FROM weeks w JOIN cohorts c ON c.id = w.cohort_id WHERE w.id = $1', [b.weekId])).rows[0];
    if (!week) return respondError(res, 404, 'Week not found');
    if (!canActOnChapter(admin, week.chapter_id)) return respondError(res, 403, 'You can only change your own chapter');
    const mem = (await pool.query(`SELECT 1 FROM memberships WHERE cohort_id = $1 AND user_id = $2 AND status IN ('admitted', 'graduated')`, [week.cohort_id, b.userId])).rows[0];
    if (!mem) return respondError(res, 400, 'That person is not in this cohort.');
    const dropIfBlank = (id) => pool.query(`DELETE FROM member_week_notes WHERE week_id = $1 AND user_id = $2 AND body = '' AND NOT strategy_done AND pitch_card IS NULL AND qa_card IS NULL`, [week.id, id]);
    if (b.action === 'score-card') {
      const wk = (await pool.query('SELECT week_number FROM weeks WHERE id = $1', [week.id])).rows[0];
      if (!wk || wk.week_number < CARD.firstWeek || wk.week_number >= 99) return respondError(res, 400, `The scoring cards start in week ${CARD.firstWeek}.`);
      const col = { pitch: 'pitch_card', qa: 'qa_card' }[b.kind];
      if (!col) return respondError(res, 400, 'Choose the pitch card or the Q&A card.');
      if (b.scores !== null && !validCard(b.scores)) return respondError(res, 400, `Give four scores, each a whole number from 1 to ${CARD.scale}.`);
      await pool.query(
        `INSERT INTO member_week_notes (week_id, user_id, ${col}, updated_by, updated_at) VALUES ($1, $2, $3::jsonb, $4, NOW())
         ON CONFLICT (week_id, user_id) DO UPDATE SET ${col} = EXCLUDED.${col}, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
        [week.id, b.userId, b.scores === null ? null : JSON.stringify(b.scores), admin.id]);
      await dropIfBlank(b.userId);
      return respondSuccess(res, 200, { data: { saved: true, points: b.scores === null ? 0 : cardPoints(b.scores, b.kind === 'pitch' ? WEIGHTS.pitchCard : WEIGHTS.qaCard) } });
    }
    if (b.action === 'tick-member') {
      const col = { strategy: 'strategy_done' }[b.field];
      if (!col) return respondError(res, 400, 'Only the strategy session can be ticked.');
      await pool.query(
        `INSERT INTO member_week_notes (week_id, user_id, ${col}, updated_by, updated_at) VALUES ($1, $2, $3, $4, NOW())
         ON CONFLICT (week_id, user_id) DO UPDATE SET ${col} = EXCLUDED.${col}, updated_by = EXCLUDED.updated_by, updated_at = NOW()`, [week.id, b.userId, b.value === true, admin.id]);
      await dropIfBlank(b.userId);
      return respondSuccess(res, 200, { data: { saved: true } });
    }
    const text = String(b.body == null ? '' : b.body);
    if (text.length > 10000) return respondError(res, 400, 'That note is too long. Keep it under 10,000 characters.');
    if (!text.trim()) {
      await pool.query(`UPDATE member_week_notes SET body = '', updated_by = $3, updated_at = NOW() WHERE week_id = $1 AND user_id = $2`, [week.id, b.userId, admin.id]);
      await dropIfBlank(b.userId);
      return respondSuccess(res, 200, { data: { saved: true, empty: true } });
    }
    const r = await pool.query(
      `INSERT INTO member_week_notes (week_id, user_id, body, updated_by, updated_at) VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (week_id, user_id) DO UPDATE SET body = EXCLUDED.body, updated_by = EXCLUDED.updated_by, updated_at = NOW() RETURNING updated_at`, [week.id, b.userId, text, admin.id]);
    return respondSuccess(res, 200, { data: { saved: true, updatedAt: r.rows[0].updated_at } });
  }
  if (!UUID.test(String(req.query.cohortId || ''))) return respondError(res, 400, 'cohortId is required');
  const cohort = (await pool.query('SELECT id, chapter_id, name FROM cohorts WHERE id = $1', [req.query.cohortId])).rows[0];
  if (!cohort) return respondError(res, 404, 'Cohort not found');
  if (!canActOnChapter(admin, cohort.chapter_id)) return respondError(res, 403, 'You can only use your own chapter');
  const who = (r) => ({ userId: r.id, name: `${r.first_name} ${r.last_name}`.trim(), email: r.email });
  if (req.query.userId) {                                   // one person, every week
    if (!UUID.test(String(req.query.userId))) return respondError(res, 400, 'Not a person.');
    const person = (await pool.query(`${inCohort} AND u.id = $2`, [cohort.id, req.query.userId])).rows[0];
    if (!person) return respondError(res, 404, 'That person is not in this cohort.');
    const weeks = (await pool.query(
      `SELECT w.id, w.week_number, w.title, n.body, n.strategy_done, n.pitch_card, n.qa_card, n.updated_at, ub.first_name AS by,
              (SELECT COUNT(*)::int FROM sessions s WHERE s.week_id = w.id) AS sessions,
              (SELECT COUNT(*)::int FROM attendance a JOIN sessions s ON s.id = a.session_id WHERE s.week_id = w.id AND a.user_id = $2) AS attended
       FROM weeks w LEFT JOIN member_week_notes n ON n.week_id = w.id AND n.user_id = $2 LEFT JOIN users ub ON ub.id = n.updated_by
       WHERE w.cohort_id = $1 ORDER BY w.week_number`, [cohort.id, person.id])).rows;
    return respondSuccess(res, 200, { data: { card: { ...CARD, weights: { pitch: WEIGHTS.pitchCard, qa: WEIGHTS.qaCard } }, person: who(person), weeks: weeks.map(w => ({ weekId: w.id, weekNumber: w.week_number, title: w.title, sessions: w.sessions, attended: w.attended, strategy: !!w.strategy_done, pitch: validCard(w.pitch_card) ? w.pitch_card : null, qa: validCard(w.qa_card) ? w.qa_card : null, cards: w.week_number >= CARD.firstWeek && w.week_number < 99, def: cardFor(w.week_number),
      note: w.body ? { body: w.body, updatedAt: w.updated_at, by: w.by || '' } : null })) } });
  }
  if (req.query.weekId) {                                   // one week, everyone
    if (!UUID.test(String(req.query.weekId))) return respondError(res, 400, 'Not a week.');
    const week = (await pool.query('SELECT id, week_number, title FROM weeks WHERE id = $1 AND cohort_id = $2', [req.query.weekId, cohort.id])).rows[0];
    if (!week) return respondError(res, 404, 'Week not found');
    const sessions = (await pool.query('SELECT COUNT(*)::int AS n FROM sessions WHERE week_id = $1', [week.id])).rows[0].n;
    const people = (await pool.query(
      `SELECT u.id, u.first_name, u.last_name, u.email, n.body, n.strategy_done, n.pitch_card, n.qa_card, n.updated_at, ub.first_name AS by,
              (SELECT COUNT(*)::int FROM attendance a JOIN sessions s ON s.id = a.session_id WHERE s.week_id = $2 AND a.user_id = u.id) AS attended
       FROM memberships m JOIN users u ON u.id = m.user_id LEFT JOIN member_week_notes n ON n.week_id = $2 AND n.user_id = u.id LEFT JOIN users ub ON ub.id = n.updated_by
       WHERE m.cohort_id = $1 AND m.status IN ('admitted', 'graduated') ORDER BY u.first_name, u.last_name`, [cohort.id, week.id])).rows;
    return respondSuccess(res, 200, { data: { card: { ...CARD, ...cardFor(week.week_number), weights: { pitch: WEIGHTS.pitchCard, qa: WEIGHTS.qaCard } }, week: { weekId: week.id, weekNumber: week.week_number, title: week.title, sessions, cards: week.week_number >= CARD.firstWeek && week.week_number < 99 },
      people: people.map(r => ({ ...who(r), attended: r.attended, strategy: !!r.strategy_done, pitch: validCard(r.pitch_card) ? r.pitch_card : null, qa: validCard(r.qa_card) ? r.qa_card : null, note: r.body ? { body: r.body, updatedAt: r.updated_at, by: r.by || '' } : null })) } });
  }
  const [weeks, people] = await Promise.all([pool.query('SELECT id, week_number, title FROM weeks WHERE cohort_id = $1 ORDER BY week_number', [cohort.id]), pool.query(`${inCohort} ORDER BY u.first_name, u.last_name`, [cohort.id])]);
  const counts = (await pool.query(`SELECT n.user_id, COUNT(*) FILTER (WHERE n.body <> '')::int AS n FROM member_week_notes n JOIN weeks w ON w.id = n.week_id WHERE w.cohort_id = $1 GROUP BY n.user_id`, [cohort.id])).rows;
  const byUser = new Map(counts.map(c => [c.user_id, c.n]));
  return respondSuccess(res, 200, { data: { weeks: weeks.rows.map(w => ({ weekId: w.id, weekNumber: w.week_number, title: w.title })), people: people.rows.map(r => ({ ...who(r), notes: byUser.get(r.id) || 0 })) } });
}

async function notesAdmin(req, res, pool, admin) {
  if (req.query.membernotes || (req.body || {}).action === 'save-member-note' || (req.body || {}).action === 'tick-member' || (req.body || {}).action === 'score-card') return memberNotesAdmin(req, res, pool, admin);
  if (!(await hasColumns(pool, 'week_notes', ['week_id', 'body']))) return respondError(res, 503, 'Notes are not switched on yet. Run database/migrations/week_notes_v1.sql in Supabase (Home, Setup check, Fix it for me).');
  const UUID = /^[0-9a-f-]{36}$/i;
  if (req.method === 'GET') {
    if (!UUID.test(String(req.query.cohortId || ''))) return respondError(res, 400, 'cohortId is required');
    const cohort = (await pool.query('SELECT id, chapter_id FROM cohorts WHERE id = $1', [req.query.cohortId])).rows[0];
    if (!cohort) return respondError(res, 404, 'Cohort not found');
    if (!canActOnChapter(admin, cohort.chapter_id)) return respondError(res, 403, 'You can only use your own chapter');
    const rows = (await pool.query(
      `SELECT n.week_id, n.body, n.updated_at, u.first_name FROM week_notes n JOIN weeks w ON w.id = n.week_id LEFT JOIN users u ON u.id = n.updated_by WHERE w.cohort_id = $1`, [cohort.id])).rows;
    return respondSuccess(res, 200, { data: Object.fromEntries(rows.map(r => [r.week_id, { body: r.body, updatedAt: r.updated_at, by: r.first_name || '' }])) });
  }
  const b = req.body || {};
  if (!UUID.test(String(b.weekId || ''))) return respondError(res, 400, 'Not a week.');
  const week = (await pool.query('SELECT w.id, c.chapter_id FROM weeks w JOIN cohorts c ON c.id = w.cohort_id WHERE w.id = $1', [b.weekId])).rows[0];
  if (!week) return respondError(res, 404, 'Week not found');
  if (!canActOnChapter(admin, week.chapter_id)) return respondError(res, 403, 'You can only change your own chapter');
  const text = String(b.body == null ? '' : b.body);
  if (text.length > 20000) return respondError(res, 400, 'That note is too long. Keep it under 20,000 characters.');
  if (!text.trim()) { await pool.query('DELETE FROM week_notes WHERE week_id = $1', [week.id]); return respondSuccess(res, 200, { data: { saved: true, empty: true } }); }
  const r = await pool.query(
    `INSERT INTO week_notes (week_id, body, updated_by, updated_at) VALUES ($1, $2, $3, NOW())
     ON CONFLICT (week_id) DO UPDATE SET body = EXCLUDED.body, updated_by = EXCLUDED.updated_by, updated_at = NOW() RETURNING updated_at`, [week.id, text, admin.id]);
  return respondSuccess(res, 200, { data: { saved: true, updatedAt: r.rows[0].updated_at } });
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
        picks: suggestFor(w.title, lib, { exclude: new Set(attachedIds), focus: focusFor(w.title) }).map(r => ({ ...slim(r), score: r.score })) };
    });
    // The library in the order of the plan: each resource sits under the week it fits best (Week 1 first), best fit first,
    // then everything that fits no week (A to Z). The admin drop-down uses this order.
    const fit = fitWeeks(weeks.map(w => ({ n: w.week_number, title: w.title, focus: focusFor(w.title) })), lib, { min: 3.5 });
    const ordered = lib.map(r => {
      const f = fit.get(r.id) || { week: null, fit: 0 };
      return { ...slim(r), week: f.week, fit: f.fit };
    }).sort((a, b) => (a.week === null) - (b.week === null) || (a.week || 0) - (b.week || 0) || b.fit - a.fit || String(a.title).localeCompare(String(b.title)));
    return respondSuccess(res, 200, { data, library: ordered });
  }
  if (req.method !== 'POST') return respondError(res, 404, 'Not found');
  const b = req.body || {};
  if (['create-week', 'update-week', 'delete-week'].includes(b.action)) return weekAdmin(req, res, pool, admin, b);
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
  if (b.action === 'move-resource') {
    // Put a prep resource earlier or later in this week's list: re-number the week's list with the two swapped.
    if (!/^[0-9a-f-]{36}$/i.test(String(b.resourceId || '')) || !['up', 'down'].includes(b.direction)) return respondError(res, 400, 'Which resource, and up or down?');
    const list = (await pool.query('SELECT resource_id FROM week_resources WHERE week_id = $1 ORDER BY position ASC, created_at ASC', [week.id])).rows.map(r => r.resource_id);
    const i = list.indexOf(b.resourceId), j = b.direction === 'up' ? i - 1 : i + 1;
    if (i < 0) return respondError(res, 404, 'That resource is not attached to this week.');
    if (j >= 0 && j < list.length) {
      [list[i], list[j]] = [list[j], list[i]];
      for (let k = 0; k < list.length; k++) await pool.query('UPDATE week_resources SET position = $3 WHERE week_id = $1 AND resource_id = $2', [week.id, list[k], k]);
    }
    return respondSuccess(res, 200, { ok: true });
  }
  if (b.action === 'remove-resource') {
    if (!/^[0-9a-f-]{36}$/i.test(String(b.resourceId || ''))) return respondError(res, 400, 'Not a resource.');
    await pool.query('DELETE FROM week_resources WHERE week_id = $1 AND resource_id = $2', [week.id, b.resourceId]);
    return respondSuccess(res, 200, { ok: true });
  }
  return respondError(res, 404, 'Not found');
}

// ---- Admin: add, edit and remove the weeks themselves ----
// POST {action:'create-week', cohortId, title, format?, weekNumber?}   - weekNumber defaults to the next free number
// POST {action:'update-week', weekId, title?, format?, weekNumber?}    - change the number, name or type
// POST {action:'delete-week', weekId, confirm?}                        - an empty week; with confirm:true its sessions, assignments and prep go with it
const FORMATS = ['masterclass', 'webinar', 'grand_pitch'];
async function weekAdmin(req, res, pool, admin, b) {
  const UUID = /^[0-9a-f-]{36}$/i;
  const cleanTitle = (t) => { const v = String(t || '').trim(); if (!v) return { err: 'A week needs a title.' }; if (v.length > 200) return { err: 'Keep the title under 200 characters.' }; return { v }; };
  const cleanNumber = (n) => { const v = Number(n); if (!Number.isInteger(v) || v < 1 || v > 99) return { err: 'The week number must be a whole number from 1 to 99.' }; return { v }; };
  if (b.action === 'create-week') {
    if (!UUID.test(String(b.cohortId || ''))) return respondError(res, 400, 'Which cohort?');
    const cohort = (await pool.query('SELECT id, chapter_id FROM cohorts WHERE id = $1', [b.cohortId])).rows[0];
    if (!cohort) return respondError(res, 404, 'Cohort not found');
    if (!canActOnChapter(admin, cohort.chapter_id)) return respondError(res, 403, 'You can only change your own chapter');
    const t = cleanTitle(b.title); if (t.err) return respondError(res, 400, t.err);
    const format = FORMATS.includes(b.format) ? b.format : 'masterclass';
    let num;
    if (b.weekNumber === undefined || b.weekNumber === null || b.weekNumber === '') {
      num = Number((await pool.query('SELECT COALESCE(MAX(week_number), 0) + 1 AS n FROM weeks WHERE cohort_id = $1 AND week_number < 99', [cohort.id])).rows[0].n);
    } else { const n = cleanNumber(b.weekNumber); if (n.err) return respondError(res, 400, n.err); num = n.v; }
    if ((await pool.query('SELECT 1 FROM weeks WHERE cohort_id = $1 AND week_number = $2', [cohort.id, num])).rows.length) return respondError(res, 409, `Week ${num} already exists. Pick another number, or change that week first.`);
    const r = await pool.query('INSERT INTO weeks (cohort_id, week_number, title, format) VALUES ($1, $2, $3, $4) RETURNING id, week_number, title, format', [cohort.id, num, t.v, format]);
    return respondSuccess(res, 201, { data: r.rows[0] });
  }
  if (!UUID.test(String(b.weekId || ''))) return respondError(res, 400, 'Which week?');
  const week = (await pool.query('SELECT w.id, w.cohort_id, w.week_number, c.chapter_id FROM weeks w JOIN cohorts c ON c.id = w.cohort_id WHERE w.id = $1', [b.weekId])).rows[0];
  if (!week) return respondError(res, 404, 'Week not found');
  if (!canActOnChapter(admin, week.chapter_id)) return respondError(res, 403, 'You can only change your own chapter');
  if (b.action === 'update-week') {
    const sets = [], params = [];
    const put = (col, val) => { params.push(val); sets.push(`${col} = $${params.length}`); };
    if ('title' in b) { const t = cleanTitle(b.title); if (t.err) return respondError(res, 400, t.err); put('title', t.v); }
    if ('format' in b) { if (!FORMATS.includes(b.format)) return respondError(res, 400, 'Pick masterclass, webinar or grand pitch.'); put('format', b.format); }
    if ('weekNumber' in b && Number(b.weekNumber) !== week.week_number) {
      const n = cleanNumber(b.weekNumber); if (n.err) return respondError(res, 400, n.err);
      if ((await pool.query('SELECT 1 FROM weeks WHERE cohort_id = $1 AND week_number = $2 AND id <> $3', [week.cohort_id, n.v, week.id])).rows.length) return respondError(res, 409, `Week ${n.v} already exists. Pick another number, or change that week first.`);
      put('week_number', n.v);
    }
    if (!sets.length) return respondError(res, 400, 'Nothing to change.');
    params.push(week.id);
    const r = await pool.query(`UPDATE weeks SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING id, week_number, title, format`, params);
    return respondSuccess(res, 200, { data: r.rows[0] });
  }
  // delete-week
  const held = (await pool.query(
    'SELECT (SELECT COUNT(*)::int FROM sessions WHERE week_id = $1) AS sessions, (SELECT COUNT(*)::int FROM assignments WHERE week_id = $1) AS assignments', [week.id])).rows[0];
  if ((held.sessions || held.assignments) && b.confirm !== true) {
    return respondError(res, 409, `This week still holds ${held.sessions} session${held.sessions === 1 ? '' : 's'} and ${held.assignments} assignment${held.assignments === 1 ? '' : 's'}. Move them to another week first, or confirm to remove them with the week.`);
  }
  await pool.query('DELETE FROM weeks WHERE id = $1', [week.id]);
  return respondSuccess(res, 200, { ok: true });
}

module.exports = { handle };
