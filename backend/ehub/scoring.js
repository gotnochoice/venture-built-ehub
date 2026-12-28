// How a Cohort member's leaderboard score is worked out. Every number lives in WEIGHTS so it is easy to change.
//
//   Masterclass attended          10      (compulsory, at Opolo Hub)
//   Webinar attended               5
//   Assignments                   each WEEK is worth 10 marks. The reviewer marks each assignment out of 10; the week's score is the
//                                 average of all that week's assignments, and one left undone counts as 0 (so doing 1 of 2 and scoring
//                                 10 is 5 out of 10). A hand-in after its deadline loses 4 marks. The deadline is the assignment's own
//                                 due date, or 7 days after the week's last live session when none is set.
//   Builder Log entry              1      (at most 3 a week, so it cannot be spammed)
//   Strategy session done          5      (the team ticks it for each person each week, in Member notes)
//   Pitch scoring card             5      (per week from week 2: four criteria scored 1 to 5; the average out of 5 is the points)
//   Q&A scoring card               0      (switched off: answering questions is one of the pitch card's four criteria)
//   Bonus or penalty             any      (an admin gives it by hand, with a reason)
//
// Counted from the cohort start date. Effort only: never the size or success of anyone's startup.
const WEIGHTS = { masterclass: 10, webinar: 5, assignmentWeek: 10, lateMarks: 4, defaultMark: 10, dueDays: 7, logEntry: 1, logPerWeekMax: 3, pitch: 5, strategy: 5, pitchCard: 5, qaCard: 0 };
// The scoring cards, filled in for each person each week from week 2: four criteria each, scored 1 to 5 (so out of 20),
// worth WEIGHTS.pitchCard / WEIGHTS.qaCard leaderboard points.
// Each week's card is about THAT week's work: the topic of the class and what the assignment asked for. Four criteria for the
// pitch and four for Q&A, each scored 1 to 5. A week with no entry here falls back to the general criteria.
// One pitch card, the same every week: four criteria scored 1 to 5, and the average out of 5 is what counts.
const CARD_GENERAL = {
  focus: 'Pitch score',
  pitch: ['Pitch deck: clear, simple and well designed', 'Presentation: confident, engaging, tells a story', 'Keeping to time: finished within the time given', 'Answering questions: direct, honest and informed'],
  qa: [],
};
const CARD_WEEKS = {};
const CARD = { firstWeek: 2, scale: 5 };
const cardFor = (weekNumber) => CARD_WEEKS[weekNumber] || CARD_GENERAL;
const validCard = (a) => Array.isArray(a) && a.length === 4 && a.every(n => Number.isInteger(n) && n >= 1 && n <= CARD.scale);
const cardPoints = (a, weight) => validCard(a) ? Math.round(a.reduce((x, y) => x + y, 0) / (4 * CARD.scale) * weight * 10) / 10 : 0;
const AWARD_KINDS = { pitch: 'Pitched 3 minutes', strategy: 'Strategy session', bonus: 'Bonus', penalty: 'Penalty' };
// What the team can still give by hand. Pitch and strategy are scored in Member notes (the pitch card and the strategy tick),
// so giving them here as well counted them twice. Old pitch awards no longer count; old strategy awards still count and are listed, so the team can
// remove any that duplicate a Member notes score.
const GIVE_KINDS = { bonus: 'Bonus', penalty: 'Penalty' };

// The mark (0 to 10) for one approved hand-in: the reviewer's mark, or - for older reviews - their three 1-to-5 ratings turned
// into a mark out of 10, or full marks when it was approved with no rating. A late hand-in loses WEIGHTS.lateMarks.
function markFrom(rubric, late) {
  const rb = rubric || {}, crit = Object.entries(rb).filter(([k]) => k !== 'mark').map(([, v]) => Number(v)).filter(n => n >= 1 && n <= 5);
  let mark = rb.mark !== undefined && rb.mark !== null && Number.isFinite(Number(rb.mark)) ? Number(rb.mark)
    : crit.length ? Math.round(crit.reduce((a, b) => a + b, 0) / crit.length * 2) : WEIGHTS.defaultMark;
  if (late) mark -= WEIGHTS.lateMarks;
  return Math.max(0, Math.min(10, mark));
}

async function safe(fn, fallback) { try { return await fn(); } catch (e) { return fallback; } }

async function windowStart(pool, cohort) {
  if (cohort.starts_on) return new Date(cohort.starts_on);
  const r = await pool.query(`SELECT MIN(starts_at) AS t FROM sessions WHERE cohort_id = $1 OR week_id IN (SELECT id FROM weeks WHERE cohort_id = $1)`, [cohort.id]);
  return r.rows[0] && r.rows[0].t ? new Date(r.rows[0].t) : new Date(cohort.created_at || Date.now());
}

// Everyone admitted to the cohort, with a breakdown and a total. Ties share a rank.
async function cohortScores(pool, cohort) {
  const start = await windowStart(pool, cohort);
  const members = (await pool.query(
    `SELECT u.id, u.first_name, u.last_name, u.email FROM memberships m JOIN users u ON u.id = m.user_id
     WHERE m.cohort_id = $1 AND m.status IN ('admitted', 'graduated') ORDER BY u.first_name, u.last_name`, [cohort.id])).rows;
  const rows = new Map(members.map(m => [m.id, { userId: m.id, firstName: m.first_name, lastName: m.last_name, name: `${m.first_name} ${m.last_name}`.trim(), email: m.email,
    sessions: 0, assignments: 0, log: 0, pitches: 0, qa: 0, strategy: 0, bonus: 0, counts: { masterclasses: 0, webinars: 0, onTime: 0, late: 0, strategy: 0, pitchCards: 0, qaCards: 0 } }]));
  const row = (id) => rows.get(id);

  (await safe(async () => (await pool.query(
    `SELECT a.user_id, s.format, COUNT(DISTINCT s.id)::int AS n FROM attendance a JOIN sessions s ON s.id = a.session_id
     WHERE s.cohort_id = $1 OR s.week_id IN (SELECT id FROM weeks WHERE cohort_id = $1) GROUP BY a.user_id, s.format`, [cohort.id])).rows, [])).forEach(r => {
    const x = row(r.user_id); if (!x) return;
    const web = r.format === 'webinar';
    x.sessions += r.n * (web ? WEIGHTS.webinar : WEIGHTS.masterclass); x.counts[web ? 'webinars' : 'masterclasses'] += r.n;
  });

  // Assignments: a week is worth WEIGHTS.assignmentWeek points, shared between its assignments (missing ones count as 0).
  const perWeek = new Map((await safe(async () => (await pool.query(
    `SELECT a.week_id, COUNT(*)::int AS n FROM assignments a JOIN weeks w ON w.id = a.week_id
     WHERE w.cohort_id = $1 AND COALESCE(a.kind, 'task') <> 'lesson' GROUP BY a.week_id`, [cohort.id])).rows, [])).map(r => [r.week_id, r.n]));
  const markSums = new Map();     // user|week -> total of that person's marks in the week
  (await safe(async () => (await pool.query(
    `SELECT DISTINCT ON (s.assignment_id, s.submitted_by) s.submitted_by AS user_id, a.week_id, s.created_at,
            COALESCE(a.due_at, (SELECT MAX(x.starts_at) FROM sessions x WHERE x.week_id = a.week_id) + ($2::text || ' days')::interval) AS due,
            (SELECT rv.rubric_scores FROM reviews rv WHERE rv.submission_id = s.id ORDER BY rv.created_at DESC LIMIT 1) AS rubric
     FROM submissions s JOIN assignments a ON a.id = s.assignment_id JOIN weeks w ON w.id = a.week_id
     WHERE w.cohort_id = $1 AND s.status = 'approved' AND COALESCE(a.kind, 'task') <> 'lesson'
     ORDER BY s.assignment_id, s.submitted_by, s.created_at ASC`, [cohort.id, String(WEIGHTS.dueDays)])).rows, [])).forEach(r => {
    const x = row(r.user_id); if (!x) return;
    const late = r.due && new Date(r.created_at) > new Date(r.due);
    const mark = markFrom(r.rubric, late);
    const k = r.user_id + '|' + r.week_id; markSums.set(k, (markSums.get(k) || 0) + mark);
    x.counts[late ? 'late' : 'onTime'] += 1;
  });
  markSums.forEach((sum, k) => { const [uid, wid] = k.split('|'), x = row(uid), n = perWeek.get(wid) || 1; if (x) x.assignments += sum / n * (WEIGHTS.assignmentWeek / 10); });
  rows.forEach(x => { x.assignments = Math.round(x.assignments * 10) / 10; });


  (await safe(async () => (await pool.query(
    `SELECT user_id, SUM(LEAST(c, $2))::int AS n FROM (SELECT user_id, date_trunc('week', created_at) AS w, COUNT(*) AS c FROM builder_log_entries WHERE created_at >= $1 GROUP BY 1, 2) t GROUP BY user_id`,
    [start, WEIGHTS.logPerWeekMax])).rows, [])).forEach(r => { const x = row(r.user_id); if (x) x.log += r.n * WEIGHTS.logEntry; });

  // What the team sets in Member notes: the strategy-session tick, and the pitch and Q&A scoring cards.
  (await safe(async () => (await pool.query(
    `SELECT n.user_id, n.strategy_done, n.pitch_card, n.qa_card FROM member_week_notes n JOIN weeks w ON w.id = n.week_id
     WHERE w.cohort_id = $1 AND w.week_number >= $2 AND w.week_number < 99`, [cohort.id, CARD.firstWeek])).rows, [])).forEach(r => {
    const x = row(r.user_id); if (!x) return;
    if (r.strategy_done) { x.strategy += WEIGHTS.strategy; x.counts.strategy += 1; }
    const pp = cardPoints(r.pitch_card, WEIGHTS.pitchCard), qp = cardPoints(r.qa_card, WEIGHTS.qaCard);
    x.pitches += pp; x.qa += qp; if (validCard(r.pitch_card)) x.counts.pitchCards += 1; if (validCard(r.qa_card)) x.counts.qaCards += 1;
  });
  (await safe(async () => (await pool.query(
    `SELECT n.user_id, COUNT(*)::int AS s FROM member_week_notes n JOIN weeks w ON w.id = n.week_id WHERE w.cohort_id = $1 AND w.week_number < $2 AND n.strategy_done GROUP BY n.user_id`, [cohort.id, CARD.firstWeek])).rows, [])).forEach(r => {
    const x = row(r.user_id); if (x) { x.strategy += r.s * WEIGHTS.strategy; x.counts.strategy += r.s; }     // the strategy session also counts in week 1
  });

  (await safe(async () => (await pool.query(`SELECT user_id, kind, SUM(points)::int AS n FROM score_adjustments WHERE cohort_id = $1 GROUP BY user_id, kind`, [cohort.id])).rows, [])).forEach(r => {
    const x = row(r.user_id); if (!x) return;
    // Pitches are scored only by the pitch card in Member notes. Old "Pitched 3 minutes" awards given by hand are
    // no longer counted: they were given for the same pitches as the cards, so they counted twice.
    if (r.kind === 'pitch') return;
    if (r.kind === 'strategy') x.strategy += r.n; else x.bonus += r.n;
  });

  const r1 = (n) => Math.round(n * 10) / 10;   // adding up tenths (2.3 + 3.4 + ...) otherwise shows as 8.999999
  const list = [...rows.values()].map(x => ({ ...x, sessions: r1(x.sessions), assignments: r1(x.assignments), log: r1(x.log), pitches: r1(x.pitches), qa: r1(x.qa), strategy: r1(x.strategy), bonus: r1(x.bonus),
    total: r1(x.sessions + x.assignments + x.log + x.pitches + x.qa + x.strategy + x.bonus) }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  list.forEach((x, i) => { x.rank = i > 0 && list[i - 1].total === x.total ? list[i - 1].rank : i + 1; });   // ties share a rank
  return { start, rows: list };
}


// ---- The Club board ----
// The Club class is self-paced and virtual: 9 modules of video lessons, plus any assignments the team adds. Each lesson has a
// multiple-choice test (marked by the hub, saved as a percentage) and a written answer (marked by the team out of 5).
const CLUB_WEIGHTS = { lessonTest: 5, lessonWritten: 5, assignment: 10, logEntry: 1, logPerWeekMax: 3, bonusMax: 5 };
const CLUB_AWARD_KINDS = { bonus: 'Bonus' };

// When the Club board counts from: the Club class's start date (set on the admin Leaderboard page to start a new class), else
// when the Club class was made.
function clubStart(cohort) { return new Date(cohort.starts_on || cohort.created_at || 0); }

// Every Club member in the Club class, with a breakdown and a total. Ties share a rank.
// opts.since: count only from this time (the weekly board), never before the class start.
async function clubScores(pool, cohort, opts = {}) {
  const start = opts.since && new Date(opts.since) > clubStart(cohort) ? new Date(opts.since) : clubStart(cohort);
  const hasSusp = await safe(async () => (await pool.query(`SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'suspended_at'`)).rows.length > 0, false);
  const members = (await pool.query(
    `SELECT DISTINCT u.id, u.first_name, u.last_name, u.email FROM memberships m JOIN users u ON u.id = m.user_id
     WHERE m.cohort_id = $1 AND m.status IN ('admitted', 'graduated') AND u.role = 'club_member' ${hasSusp ? 'AND u.suspended_at IS NULL' : ''}`, [cohort.id])).rows;
  const rows = new Map(members.map(m => [m.id, { userId: m.id, firstName: m.first_name, lastName: m.last_name, name: `${m.first_name} ${m.last_name}`.trim(), email: m.email,
    tests: 0, written: 0, assignments: 0, log: 0, bonus: 0, counts: { lessons: 0, writtenMarked: 0, assignments: 0 } }]));
  const row = (id) => rows.get(id);

  // Lessons and assignments handed in (and approved) since the class started. Each counts once, at its latest mark.
  (await safe(async () => (await pool.query(
    `SELECT DISTINCT ON (s.assignment_id, s.submitted_by) s.submitted_by AS user_id, COALESCE(a.kind, 'task') AS kind, s.score, s.created_at, a.due_at,
            (SELECT rv.rubric_scores FROM reviews rv WHERE rv.submission_id = s.id ORDER BY rv.created_at DESC LIMIT 1) AS rubric
     FROM submissions s JOIN assignments a ON a.id = s.assignment_id JOIN weeks w ON w.id = a.week_id
     WHERE w.cohort_id = $1 AND s.status = 'approved' AND s.created_at >= $2
     ORDER BY s.assignment_id, s.submitted_by, s.created_at DESC`, [cohort.id, start])).rows, [])).forEach(r => {
    const x = row(r.user_id); if (!x) return;
    if (r.kind === 'lesson') {
      x.counts.lessons += 1;
      x.tests += Math.max(0, Math.min(100, Number(r.score) || 0)) / 100 * CLUB_WEIGHTS.lessonTest;
      const m = r.rubric && r.rubric.mark !== undefined && r.rubric.mark !== null ? Number(r.rubric.mark) : NaN;
      if (Number.isFinite(m)) { x.written += Math.max(0, Math.min(CLUB_WEIGHTS.lessonWritten, m)); x.counts.writtenMarked += 1; }
    } else {
      x.counts.assignments += 1;
      x.assignments += markFrom(r.rubric, r.due_at && new Date(r.created_at) > new Date(r.due_at)) / 10 * CLUB_WEIGHTS.assignment;
    }
  });

  (await safe(async () => (await pool.query(
    `SELECT user_id, SUM(LEAST(c, $2))::int AS n FROM (SELECT user_id, date_trunc('week', created_at) AS w, COUNT(*) AS c FROM builder_log_entries WHERE created_at >= $1 GROUP BY 1, 2) t GROUP BY user_id`,
    [start, CLUB_WEIGHTS.logPerWeekMax])).rows, [])).forEach(r => { const x = row(r.user_id); if (x) x.log += r.n * CLUB_WEIGHTS.logEntry; });

  (await safe(async () => (await pool.query(`SELECT user_id, SUM(points)::int AS n FROM score_adjustments WHERE cohort_id = $1 AND created_at >= $2 GROUP BY user_id`, [cohort.id, start])).rows, [])).forEach(r => {
    const x = row(r.user_id); if (x) x.bonus += r.n;
  });

  const r1 = (n) => Math.round(n * 10) / 10;
  const list = [...rows.values()].map(x => ({ ...x, tests: r1(x.tests), written: r1(x.written), assignments: r1(x.assignments), total: r1(x.tests + x.written + x.assignments + x.log + x.bonus) }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  list.forEach((x, i) => { x.rank = i > 0 && list[i - 1].total === x.total ? list[i - 1].rank : i + 1; });
  return { start, rows: list };
}

// One member's assignment score for one week: out of WEIGHTS.assignmentWeek, however many assignments the week has.
async function weekScoreFor(pool, weekId, userId) {
  const total = (await pool.query(`SELECT COUNT(*)::int AS n FROM assignments WHERE week_id = $1 AND COALESCE(kind, 'task') <> 'lesson'`, [weekId])).rows[0].n;
  if (!total) return null;
  const rows = (await pool.query(
    `SELECT DISTINCT ON (s.assignment_id) s.created_at,
            COALESCE(a.due_at, (SELECT MAX(x.starts_at) FROM sessions x WHERE x.week_id = a.week_id) + ($3::text || ' days')::interval) AS due,
            (SELECT rv.rubric_scores FROM reviews rv WHERE rv.submission_id = s.id ORDER BY rv.created_at DESC LIMIT 1) AS rubric
     FROM submissions s JOIN assignments a ON a.id = s.assignment_id
     WHERE a.week_id = $1 AND s.submitted_by = $2 AND s.status = 'approved' AND COALESCE(a.kind, 'task') <> 'lesson'
     ORDER BY s.assignment_id, s.created_at ASC`, [weekId, userId, String(WEIGHTS.dueDays)])).rows;
  const sum = rows.reduce((t, r) => t + markFrom(r.rubric, r.due && new Date(r.created_at) > new Date(r.due)), 0);
  return { score: Math.round(sum / total * (WEIGHTS.assignmentWeek / 10) * 10) / 10, outOf: WEIGHTS.assignmentWeek, marked: rows.length, total };
}

module.exports = { GIVE_KINDS, CLUB_WEIGHTS, CLUB_AWARD_KINDS, clubScores, clubStart, markFrom, weekScoreFor, WEIGHTS, AWARD_KINDS, CARD, CARD_WEEKS, cardFor, validCard, cardPoints, cohortScores };
