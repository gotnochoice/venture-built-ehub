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
//   Pitch scoring card            10      (per week from week 2: four criteria scored 1 to 5, out of 20, shown as 10 points)
//   Q&A scoring card              10      (the same, for answering questions)
//   Bonus or penalty             any      (an admin gives it by hand, with a reason)
//
// Counted from the cohort start date. Effort only: never the size or success of anyone's startup.
const WEIGHTS = { masterclass: 10, webinar: 5, assignmentWeek: 10, lateMarks: 4, defaultMark: 10, dueDays: 7, logEntry: 1, logPerWeekMax: 3, pitch: 5, strategy: 5, pitchCard: 10, qaCard: 10 };
// The scoring cards, filled in for each person each week from week 2: four criteria each, scored 1 to 5 (so out of 20),
// worth WEIGHTS.pitchCard / WEIGHTS.qaCard leaderboard points.
// Each week's card is about THAT week's work: the topic of the class and what the assignment asked for. Four criteria for the
// pitch and four for Q&A, each scored 1 to 5. A week with no entry here falls back to the general criteria.
const CARD_GENERAL = {
  focus: 'The pitch',
  pitch: ['Problem: clear, real and felt', 'Solution: what it is and why you', 'Delivery: clear, confident, on time', 'Evidence: numbers, customers, progress'],
  qa: ['Knows their numbers and facts', 'Answers the question that was asked', 'Handles the tough questions', 'Calm, honest and open to feedback'],
};
const CARD_WEEKS = {
  2: { focus: 'Problem validation',
    pitch: ['Problem stated clearly in one sentence', 'Who has it: a specific customer, not "everyone"', 'Evidence: people spoken to and what they said', 'How painful: what people do about it today and what it costs them'],
    qa: ['Explains how they ran the interviews (the Mom Test)', 'Backs claims with real quotes and numbers', 'Says what surprised them or what they got wrong', 'Honest about how strong the problem really is'] },
  3: { focus: 'Solution validation and the MVP',
    pitch: ['The smallest version they built, and why that one', 'Who tested it and how many people', 'What testers did and said (finished the task, complaints)', 'What they will change next, and why'],
    qa: ['Explains why this solution fits the problem', 'Shows commitment: paid, waitlist, introductions', 'Honest about what is missing or not built yet', 'Clear on the next test'] },
  4: { focus: 'Market size, competition and business model',
    pitch: ['Market size: TAM, SAM and SOM with the sums shown', 'Competitors compared fairly (direct, indirect, doing nothing)', 'How the money comes in: price, who pays, why this price', 'First 10 customers: who they are and how to reach them'],
    qa: ['Defends the market numbers and where they come from', 'Names the competitor that could hurt them, and the response', 'Justifies the price', 'Has a real plan for the first customers'] },
  5: { focus: 'Unit economics and the financial model',
    pitch: ['Price and the cost to serve one customer (margin)', 'CAC, LTV and payback time', 'Burn, runway and the 12-month forecast', 'The riskiest assumptions and how they will test them'],
    qa: ['Knows every number in the model', 'Can change an assumption and explain what happens', 'Honest about where the numbers could be wrong', 'Ties the model to the customers they spoke to'] },
  6: { focus: 'Investor feedback on the model',
    pitch: ['Shows what changed after the investor feedback', 'Updated model: effect on CAC, margin and runway', 'Says what they agree and disagree with, and why', 'Clear improvement since last time'],
    qa: ['Takes tough feedback calmly', 'Explains the changes clearly', 'Defends what they kept with evidence', 'Asks good questions back'] },
  7: { focus: 'The moat',
    pitch: ['The moat in one clear sentence', 'Evidence it is real today, not just a plan', 'What happens when a bigger competitor copies them', 'How the moat gets stronger every month'],
    qa: ['Names the kind of moat and why it fits', 'Answers the "competitor with 10 times your money" question', 'Gives proof: a customer, a contract, data', 'Honest about the weak spots'] },
  8: { focus: 'Fundraising: cap table, the raise and legal basics',
    pitch: ['Cap table today and after the raise', 'How much, and why that amount (runway and milestones)', 'Use of the money in percentages', 'Whether now is the right time to raise'],
    qa: ['Understands SAFEs, caps and dilution', 'Explains the valuation or cap they chose', 'Knows the legal basics: registered, founder agreement', 'Answers "why this much, and why now"'] },
  9: { focus: 'Traction',
    pitch: ['Three progress numbers: last month and this month', 'What they did to move them, and what worked best', 'What failed and what they learned', 'A clear goal for the next two weeks'],
    qa: ['Explains the growth honestly, no vanity numbers', 'Knows where their users come from', 'Says what they would do with more time or money', 'Next steps are specific'] },
  10: { focus: 'Storytelling and the pitch deck',
    pitch: ['The story runs in order: problem, solution, why now', 'Deck: one idea a slide, big text, their own numbers', 'The ask is clear: how much, and what it gets them to', 'Fits in 3 minutes and lands the one thing to remember'],
    qa: ['Handles questions on any slide', 'Stays on message without reading', 'Quick, direct answers', 'Confident under pressure'] },
  11: { focus: 'Selection pitch',
    pitch: ['The deck is clearer after the teardown', 'Under 3 minutes and well rehearsed', 'A strong opening and a memorable close', 'Would an investor want a second meeting?'],
    qa: ['Answers the panel clearly and honestly', 'Handles the hardest questions', 'Shows they know their business inside out', 'Composed in front of investors'] },
  12: { focus: 'Rehearsal and the Grand Pitch',
    pitch: ['The final deck, and the one number everyone remembers', 'Delivery: pace, eye contact, energy', 'Clear improvement since selection', 'Ready for the Summit stage'],
    qa: ['Has prepared answers to the 10 hardest questions', 'Calm and natural', 'Short, direct and honest', 'Turns tough questions into strengths'] },
};
const CARD = { firstWeek: 2, scale: 5 };
const cardFor = (weekNumber) => CARD_WEEKS[weekNumber] || CARD_GENERAL;
const validCard = (a) => Array.isArray(a) && a.length === 4 && a.every(n => Number.isInteger(n) && n >= 1 && n <= CARD.scale);
const cardPoints = (a, weight) => validCard(a) ? Math.round(a.reduce((x, y) => x + y, 0) / (4 * CARD.scale) * weight * 10) / 10 : 0;
const AWARD_KINDS = { pitch: 'Pitched 3 minutes', strategy: 'Strategy session', bonus: 'Bonus', penalty: 'Penalty' };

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
    if (r.kind === 'pitch') x.pitches += r.n; else if (r.kind === 'strategy') x.strategy += r.n; else x.bonus += r.n;
  });

  const list = [...rows.values()].map(x => ({ ...x, total: Math.round((x.sessions + x.assignments + x.log + x.pitches + x.qa + x.strategy + x.bonus) * 10) / 10 }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  list.forEach((x, i) => { x.rank = i > 0 && list[i - 1].total === x.total ? list[i - 1].rank : i + 1; });   // ties share a rank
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

module.exports = { markFrom, weekScoreFor, WEIGHTS, AWARD_KINDS, CARD, CARD_WEEKS, cardFor, validCard, cardPoints, cohortScores };
