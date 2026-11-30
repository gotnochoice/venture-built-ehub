// How a Cohort member's leaderboard score is worked out. Every number lives in WEIGHTS so it is easy to change.
//
//   Masterclass attended          10      (compulsory, at Opolo Hub)
//   Webinar attended               5
//   Assignment approved, on time  20
//   Assignment approved, late     12
//   Reviewer's quality mark       up to +5 per approved assignment (the average of the reviewer's 1 to 5 marks)
//   Weekly check-in written        2
//   Builder Log entry              1      (at most 3 a week, so it cannot be spammed)
//   Pitched 3 minutes              5      (an admin awards it)
//   Weekly strategy session        5      (an admin awards it)
//   Bonus or penalty             any      (an admin awards it, with a reason)
//
// Counted from the cohort start date. Effort only: never the size or success of anyone's startup.
const WEIGHTS = { masterclass: 10, webinar: 5, assignmentOnTime: 20, assignmentLate: 12, qualityMax: 5, checkin: 2, logEntry: 1, logPerWeekMax: 3, pitch: 5, strategy: 5 };
const AWARD_KINDS = { pitch: 'Pitched 3 minutes', strategy: 'Strategy session', bonus: 'Bonus', penalty: 'Penalty' };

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
    sessions: 0, assignments: 0, quality: 0, checkins: 0, log: 0, pitches: 0, strategy: 0, bonus: 0, counts: { masterclasses: 0, webinars: 0, onTime: 0, late: 0 } }]));
  const row = (id) => rows.get(id);

  (await safe(async () => (await pool.query(
    `SELECT a.user_id, s.format, COUNT(DISTINCT s.id)::int AS n FROM attendance a JOIN sessions s ON s.id = a.session_id
     WHERE s.cohort_id = $1 OR s.week_id IN (SELECT id FROM weeks WHERE cohort_id = $1) GROUP BY a.user_id, s.format`, [cohort.id])).rows, [])).forEach(r => {
    const x = row(r.user_id); if (!x) return;
    const web = r.format === 'webinar';
    x.sessions += r.n * (web ? WEIGHTS.webinar : WEIGHTS.masterclass); x.counts[web ? 'webinars' : 'masterclasses'] += r.n;
  });

  (await safe(async () => (await pool.query(
    `SELECT DISTINCT ON (s.assignment_id, s.submitted_by) s.submitted_by AS user_id, a.due_at, s.created_at,
            (SELECT rv.rubric_scores FROM reviews rv WHERE rv.submission_id = s.id ORDER BY rv.created_at DESC LIMIT 1) AS rubric
     FROM submissions s JOIN assignments a ON a.id = s.assignment_id JOIN weeks w ON w.id = a.week_id
     WHERE w.cohort_id = $1 AND s.status = 'approved' AND COALESCE(a.kind, 'task') <> 'lesson'
     ORDER BY s.assignment_id, s.submitted_by, s.created_at ASC`, [cohort.id])).rows, [])).forEach(r => {
    const x = row(r.user_id); if (!x) return;
    const late = r.due_at && new Date(r.created_at) > new Date(r.due_at);
    x.assignments += late ? WEIGHTS.assignmentLate : WEIGHTS.assignmentOnTime; x.counts[late ? 'late' : 'onTime'] += 1;
    const marks = Object.values(r.rubric || {}).map(Number).filter(n => n >= 1 && n <= 5);
    if (marks.length) x.quality += Math.round(marks.reduce((a, b) => a + b, 0) / marks.length / 5 * WEIGHTS.qualityMax);
  });

  (await safe(async () => (await pool.query(`SELECT user_id, COUNT(*)::int AS n FROM weekly_checkins WHERE created_at >= $1 GROUP BY user_id`, [start])).rows, [])).forEach(r => { const x = row(r.user_id); if (x) x.checkins += r.n * WEIGHTS.checkin; });

  (await safe(async () => (await pool.query(
    `SELECT user_id, SUM(LEAST(c, $2))::int AS n FROM (SELECT user_id, date_trunc('week', created_at) AS w, COUNT(*) AS c FROM builder_log_entries WHERE created_at >= $1 GROUP BY 1, 2) t GROUP BY user_id`,
    [start, WEIGHTS.logPerWeekMax])).rows, [])).forEach(r => { const x = row(r.user_id); if (x) x.log += r.n * WEIGHTS.logEntry; });

  (await safe(async () => (await pool.query(`SELECT user_id, kind, SUM(points)::int AS n FROM score_adjustments WHERE cohort_id = $1 GROUP BY user_id, kind`, [cohort.id])).rows, [])).forEach(r => {
    const x = row(r.user_id); if (!x) return;
    if (r.kind === 'pitch') x.pitches += r.n; else if (r.kind === 'strategy') x.strategy += r.n; else x.bonus += r.n;
  });

  const list = [...rows.values()].map(x => ({ ...x, total: x.sessions + x.assignments + x.quality + x.checkins + x.log + x.pitches + x.strategy + x.bonus }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  list.forEach((x, i) => { x.rank = i > 0 && list[i - 1].total === x.total ? list[i - 1].rank : i + 1; });   // ties share a rank
  return { start, rows: list };
}

module.exports = { WEIGHTS, AWARD_KINDS, cohortScores };
