const crypto = require('crypto');
const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');
const { clubLocks } = require('./clubGate');

// Club badges and the Club certificate. Worked out from what members have done (nothing is stored), so they are always right
// and appear for work done before this existed.
//
// GET /api/v1/awards                     - your badges, streak and certificate (Club members; ?userId= for admins)
// GET /api/v1/awards?certificate=CODE    - public: the certificate behind a shared link (no sign-in), for LinkedIn and employers

const MODULE_NAMES = ['What is a startup', 'Finding a real problem', 'Talking to users', 'Market and competition', 'Testing and building the solution',
  'First customers', 'Business model and pricing', 'Team and co-founders', 'Pitching and fundraising'];

// The badges, in the order they are shown. Module badges come first (one for each of the 9 modules).
const BADGES = [
  ...MODULE_NAMES.map((n, i) => ({ key: `module-${i + 1}`, group: 'module', icon: String(i + 1), name: n, how: `Finish Module ${i + 1}: every lesson and its assignment approved.` })),
  { key: 'first-lesson', group: 'milestone', icon: '🚀', name: 'First step', how: 'Pass your first class test.' },
  { key: 'halfway', group: 'milestone', icon: '⛰️', name: 'Halfway there', how: 'Finish 5 of the 9 modules.' },
  { key: 'graduate', group: 'milestone', icon: '🎓', name: 'Club graduate', how: 'Finish all 9 modules. You get the Club certificate.' },
  { key: 'perfect', group: 'skill', icon: '💯', name: 'Perfect score', how: 'Score 100% on a class test.' },
  { key: 'streak-4', group: 'skill', icon: '🔥', name: '4-week streak', how: 'Do something 4 weeks in a row: hand in a lesson or write in your Builder Log.' },
  { key: 'log-10', group: 'skill', icon: '📓', name: 'Builder', how: 'Write 10 Builder Log entries.' },
  { key: 'events-3', group: 'skill', icon: '🤝', name: 'Shows up', how: 'Check in at 3 events or sessions.' },
];

const secret = () => process.env.JWT_SECRET || process.env.CERT_SECRET || 'vb-cert';
const certCode = (userId, cohortId) => crypto.createHmac('sha256', secret()).update(`club-cert:${userId}:${cohortId}`).digest('hex').slice(0, 16);

// Monday 00:00 in Lagos (UTC+1, no daylight saving) for a date, as a UTC timestamp.
function lagosWeek(d) { const l = new Date(new Date(d).getTime() + 3600e3); const day = (l.getUTCDay() + 6) % 7; return Date.UTC(l.getUTCFullYear(), l.getUTCMonth(), l.getUTCDate() - day) - 3600e3; }

async function safe(fn, fallback) { try { return await fn(); } catch (e) { return fallback; } }

async function clubOf(pool, userId) {
  return (await pool.query(
    `SELECT c.id, c.name, c.chapter_id, ch.name AS chapter_name FROM memberships m JOIN cohorts c ON c.id = m.cohort_id LEFT JOIN chapters ch ON ch.id = c.chapter_id
      WHERE m.user_id = $1 AND m.status IN ('admitted', 'graduated') AND c.kind = 'club_track' ORDER BY m.created_at DESC LIMIT 1`, [userId])).rows[0] || null;
}

async function awardsFor(pool, club, userId) {
  const { items } = await clubLocks(pool, club.id, userId, 'club_member');
  const byWeek = new Map();
  items.forEach(i => { const w = byWeek.get(i.weekNumber) || []; w.push(i); byWeek.set(i.weekNumber, w); });
  // When they handed in their last piece of work in each module. Lessons or assignments the team adds to a module AFTER that
  // are not needed for the badge, so a new lesson never takes away a badge or a certificate someone already earned.
  const handedAt = new Map((await safe(async () => (await pool.query(
    `SELECT w.week_number AS n, MAX(s.created_at) AS at FROM submissions s JOIN assignments a ON a.id = s.assignment_id JOIN weeks w ON w.id = a.week_id
      WHERE w.cohort_id = $1 AND s.submitted_by = $2 AND s.status = 'approved' GROUP BY w.week_number`, [club.id, userId])).rows, [])).map(r => [Number(r.n), new Date(r.at).getTime()]));
  const needed = (n) => { const at = handedAt.get(n); return (byWeek.get(n) || []).filter(i => i.status === 'done' || !at || !i.createdAt || new Date(i.createdAt).getTime() <= at); };
  const moduleDone = (n) => { const w = needed(n); return w.length > 0 && w.every(i => i.status === 'done'); };
  const modulesDone = MODULE_NAMES.filter((_, i) => moduleDone(i + 1)).length;
  const lessonsPassed = items.filter(i => i.kind === 'lesson' && i.status === 'done').length;

  const perfect = await safe(async () => (await pool.query(
    `SELECT 1 FROM submissions s JOIN assignments a ON a.id = s.assignment_id JOIN weeks w ON w.id = a.week_id
      WHERE w.cohort_id = $1 AND s.submitted_by = $2 AND a.kind = 'lesson' AND s.score >= 100 LIMIT 1`, [club.id, userId])).rows.length > 0, false);
  const logCount = await safe(async () => (await pool.query('SELECT COUNT(*)::int AS n FROM builder_log_entries WHERE user_id = $1', [userId])).rows[0].n, 0);
  const events = await safe(async () => (await pool.query('SELECT COUNT(*)::int AS n FROM attendance WHERE user_id = $1', [userId])).rows[0].n, 0);

  // Weekly streak: weeks (Monday to Sunday, Lagos time) with a lesson handed in or a Builder Log entry.
  const times = [
    ...(await safe(async () => (await pool.query('SELECT created_at FROM builder_log_entries WHERE user_id = $1', [userId])).rows, [])),
    ...(await safe(async () => (await pool.query(
      `SELECT s.created_at FROM submissions s JOIN assignments a ON a.id = s.assignment_id JOIN weeks w ON w.id = a.week_id WHERE w.cohort_id = $1 AND s.submitted_by = $2`, [club.id, userId])).rows, [])),
  ];
  const weeks = new Set(times.map(r => lagosWeek(r.created_at)));
  const WEEK = 7 * 864e5, thisWeek = lagosWeek(Date.now());
  let best = 0, run = 0, prev = null;
  [...weeks].sort((a, b) => a - b).forEach(w => { run = prev !== null && Math.round((w - prev) / WEEK) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = w; });
  // The current streak counts up to this week, or up to last week if nothing is done yet this week (it is not lost until Monday).
  let current = 0; for (let w = weeks.has(thisWeek) ? thisWeek : thisWeek - WEEK; weeks.has(w); w -= WEEK) current++;

  const earned = {
    'first-lesson': [lessonsPassed >= 1, `${Math.min(lessonsPassed, 1)}/1`],
    halfway: [modulesDone >= 5, `${Math.min(modulesDone, 5)}/5 modules`],
    graduate: [modulesDone >= 9, `${modulesDone}/9 modules`],
    perfect: [perfect, perfect ? '' : 'Not yet'],
    'streak-4': [best >= 4, `Best ${best} week${best === 1 ? '' : 's'}`],
    'log-10': [logCount >= 10, `${Math.min(logCount, 10)}/10 entries`],
    'events-3': [events >= 3, `${Math.min(events, 3)}/3 events`],
  };
  const badges = BADGES.map(b => {
    if (b.group === 'module') { const n = Number(b.key.split('-')[1]); const w = needed(n); return { ...b, earned: moduleDone(n), progress: `${w.filter(i => i.status === 'done').length}/${w.length}` }; }
    const [ok, progress] = earned[b.key]; return { ...b, earned: !!ok, progress };
  });

  let certificate = null;
  if (modulesDone >= 9) {
    const issued = await safe(async () => (await pool.query(
      `SELECT MAX(COALESCE(s.updated_at, s.created_at)) AS at FROM submissions s JOIN assignments a ON a.id = s.assignment_id JOIN weeks w ON w.id = a.week_id
        WHERE w.cohort_id = $1 AND s.submitted_by = $2 AND s.status = 'approved'`, [club.id, userId])).rows[0].at, null);
    certificate = { code: certCode(userId, club.id), issuedAt: issued };
  }
  return { cohort: club.name, badges, earnedCount: badges.filter(b => b.earned).length, modulesDone, streak: { current, best, thisWeek: weeks.has(thisWeek) }, certificate };
}

async function handle(req, res) {
  if (req.method !== 'GET') return respondError(res, 404, 'Not found');
  const pool = getPool();

  // Public: a shared certificate link. Only the name, the class and the date are shown.
  if (req.query.certificate) {
    const code = String(req.query.certificate).toLowerCase();
    if (!/^[0-9a-f]{16}$/.test(code)) return respondError(res, 404, 'Certificate not found.');
    const people = (await pool.query(
      `SELECT u.id, u.first_name, u.last_name, c.id AS cohort_id, c.name, c.chapter_id, ch.name AS chapter_name
         FROM memberships m JOIN cohorts c ON c.id = m.cohort_id JOIN users u ON u.id = m.user_id LEFT JOIN chapters ch ON ch.id = c.chapter_id
        WHERE c.kind = 'club_track' AND m.status IN ('admitted', 'graduated')`)).rows;
    const p = people.find(x => certCode(x.id, x.cohort_id) === code);
    if (!p) return respondError(res, 404, 'Certificate not found.');
    const a = await awardsFor(pool, { id: p.cohort_id, name: p.name }, p.id);
    if (!a.certificate) return respondError(res, 404, 'Certificate not found.');
    return respondSuccess(res, 200, { data: { name: `${p.first_name} ${p.last_name}`.trim(), cohort: p.name, chapter: p.chapter_name || '', issuedAt: a.certificate.issuedAt, code,
      modules: MODULE_NAMES } });
  }

  const user = requireAuth(req, res);
  if (!user) return;
  let who = user.id;
  if (req.query.userId && ['chapter_admin', 'super_admin'].includes(user.role)) who = String(req.query.userId);
  const club = await clubOf(pool, who);
  if (!club) return respondSuccess(res, 200, { data: null });
  return respondSuccess(res, 200, { data: await awardsFor(pool, club, who) });
}

module.exports = { handle, awardsFor, clubOf, BADGES, MODULE_NAMES, lagosWeek };
