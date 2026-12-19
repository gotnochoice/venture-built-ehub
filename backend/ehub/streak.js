// The day streak: how many days in a row a member OPENED the hub (each day is one row in member_days, Lagos date).
// Nothing else is needed: no video, no entry, just opening it. Three kindnesses so a streak does not vanish for no good reason:
//   - today never breaks it (the day is not over),
//   - Saturday and Sunday are rest days: missing them costs nothing,
//   - one missed weekday is forgiven.
// Two missed weekdays in a row end it.
// Until database/migrations/member_days_v1.sql has run, the same streak is worked out from the days a member did something in the hub.
const LAGOS = 'Africa/Lagos';
const lagosToday = (now = new Date()) => now.toLocaleDateString('en-CA', { timeZone: LAGOS });   // YYYY-MM-DD
const shift = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const weekdayOf = (s) => new Date(s + 'T00:00:00Z').getUTCDay();   // 0 Sunday ... 6 Saturday

// `active` is a Set of 'YYYY-MM-DD' (Lagos days); returns the streak as of `today`.
function streakFrom(active, today) {
  return streakDetailFrom(active, today).streak;
}

// Same walk as streakFrom, but also says how much forgiveness is left and whether
// the streak is "at risk" - the forgiveness is already used up, today has no
// activity yet, and missing today (once it's over) would end the streak.
function streakDetailFrom(active, today) {
  // How far back this member's recorded activity actually goes - a gap past that point is "before they
  // started", not a missed day, so it must never eat into their forgiveness (a brand-new member whose
  // history only covers a handful of days would otherwise look like they'd already used their one skip).
  let oldest = -1;
  active.forEach(d => { if (d <= today) { const n = Math.round((new Date(today + 'T00:00:00Z') - new Date(d + 'T00:00:00Z')) / 86400000); if (n > oldest) oldest = n; } });

  let streak = 0, forgiven = 0;
  for (let i = 0; i < 120; i++) {
    const d = shift(today, i);
    if (active.has(d)) { streak++; continue; }
    if (i === 0) continue;                                  // today is not over yet
    if (i > oldest + 1) break;                              // past the edge of their history: nothing to forgive
    const w = weekdayOf(d); if (w === 0 || w === 6) continue;   // rest days
    if (forgiven < 1) { forgiven++; continue; }             // one missed weekday is forgiven
    break;
  }
  const forgivenLeft = Math.max(0, 1 - forgiven);
  const todayActive = active.has(today);
  const todayIsWeekday = weekdayOf(today) !== 0 && weekdayOf(today) !== 6;
  const atRisk = streak > 0 && !todayActive && todayIsWeekday && forgivenLeft === 0;
  return { streak, forgivenLeft, atRisk };
}

// Milestones worth a one-time celebration. Kept in ascending order.
const MILESTONES = [7, 30, 60, 100];

// Each source: [table, member column, time column, whether the time column is already a Lagos date].
const SOURCES = [
  ['builder_log_entries', 'user_id', 'created_at'],
  ['learn_completions', 'user_id', 'created_at'],
  ['attendance', 'user_id', 'checked_in_at'],
  ['submissions', 'submitted_by', 'created_at'],
  ['resource_progress', 'user_id', 'completed_at'],
  ['weekly_checkins', 'user_id', 'created_at'],
  ['forum_messages', 'sender_id', 'created_at'],
  ['member_days', 'user_id', 'day', true],
];

async function activeDays(pool, userId) {
  const sets = await Promise.all(SOURCES.map(async ([table, who, when, isDate]) => {
    try {
      const sql = isDate
        ? `SELECT DISTINCT to_char(${when}, 'YYYY-MM-DD') AS d FROM ${table} WHERE ${who} = $1 AND ${when} >= (NOW() - INTERVAL '130 days')::date`
        : `SELECT DISTINCT to_char((${when} AT TIME ZONE 'UTC') AT TIME ZONE '${LAGOS}', 'YYYY-MM-DD') AS d FROM ${table} WHERE ${who} = $1 AND ${when} >= NOW() - INTERVAL '130 days'`;
      return (await pool.query(sql, [userId])).rows.map(x => x.d);
    } catch (e) { return []; }     // a table that is not there yet simply adds nothing
  }));
  return new Set(sets.flat());
}

// The days a member opened the hub; null when the member_days table does not exist yet.
async function openedDays(pool, userId) {
  try {
    const r = await pool.query(`SELECT to_char(day, 'YYYY-MM-DD') AS d FROM member_days WHERE user_id = $1 AND day >= (NOW() - INTERVAL '130 days')::date`, [userId]);
    return new Set(r.rows.map(x => x.d));
  } catch (e) { return null; }
}

async function computeStreak(pool, userId, now = new Date()) {
  const today = lagosToday(now);
  const opened = await openedDays(pool, userId);
  return streakFrom(opened || await activeDays(pool, userId), today);
}

// Same as computeStreak, but with the forgiveness/at-risk detail the dashboard and the
// daily nudge both need.
async function computeStreakDetail(pool, userId, now = new Date()) {
  const today = lagosToday(now);
  const opened = await openedDays(pool, userId);
  return streakDetailFrom(opened || await activeDays(pool, userId), today);
}

// Remember that this member opened the hub today (at most one database write per member per day, per server instance).
const seen = new Map();
async function recordVisit(pool, userId, now = new Date()) {
  const day = lagosToday(now);
  if (seen.get(userId) === day) return;
  try { await pool.query('INSERT INTO member_days (user_id, day) VALUES ($1, $2) ON CONFLICT DO NOTHING', [userId, day]); seen.set(userId, day); }
  catch (e) { /* the table is not there yet: nothing to record */ }
}

// Run once a day (see api/cron/digest.js). For every member with a push subscription:
//   - if their streak is at risk (forgiveness used up, nothing done today, not a weekend),
//     and they haven't already been pinged for today, send a "last chance" push;
//   - if their streak just reached a milestone (7/30/60/100) they haven't been
//     celebrated for yet, send a milestone push and remember it so it only fires once.
// Both are best-effort: a push failure, or streak_notify_v1.sql not having run yet,
// never breaks the rest of the cron.
async function checkStreaksForNudgesAndMilestones(pool, now = new Date()) {
  const today = lagosToday(now);
  let notified = 0, celebrated = 0;
  try {
    const { configured, notify } = require('../push');
    if (!configured()) return { notified, celebrated, skipped: 'push not configured' };
    const hasSusp = await (async () => { try { await pool.query('SELECT suspended_at FROM users LIMIT 0'); return true; } catch (e) { return false; } })();
    const people = (await pool.query(
      `SELECT DISTINCT u.id, COALESCE(u.streak_milestone_seen, 0) AS seen, u.streak_risk_notified_on
       FROM users u JOIN push_subscriptions s ON s.user_id = u.id
       WHERE u.role IN ('community_member', 'club_member', 'cohort_member') ${hasSusp ? 'AND u.suspended_at IS NULL' : ''}`
    )).rows;
    for (const p of people) {
      const detail = await computeStreakDetail(pool, p.id, now);
      const lastNotified = p.streak_risk_notified_on ? lagosToday(new Date(p.streak_risk_notified_on)) : null;
      if (detail.atRisk && lastNotified !== today) {
        const r = await notify(pool, [p.id], {
          title: `Your ${detail.streak}-day streak ends today`,
          body: 'Open the Hub before the day is out to keep it alive.',
          url: '/', tag: 'streak-risk', category: 'streak',
        });
        if (r.sent) { notified++; await pool.query('UPDATE users SET streak_risk_notified_on = $1 WHERE id = $2', [today, p.id]).catch(() => {}); }
      }
      const hit = MILESTONES.filter(m => m <= detail.streak).pop();
      if (hit && hit > Number(p.seen || 0)) {
        const r = await notify(pool, [p.id], {
          title: `🔥 ${hit}-day streak!`,
          body: `You've opened the Hub ${hit} days running. Keep it going.`,
          url: '/', tag: 'streak-milestone', category: 'streak',
        });
        if (r.sent) { celebrated++; await pool.query('UPDATE users SET streak_milestone_seen = $1 WHERE id = $2', [hit, p.id]).catch(() => {}); }
      }
    }
  } catch (e) { return { notified, celebrated, error: e && e.message }; }
  return { notified, celebrated };
}

module.exports = { computeStreak, computeStreakDetail, recordVisit, streakFrom, streakDetailFrom, lagosToday, openedDays, MILESTONES, checkStreaksForNudgesAndMilestones };
