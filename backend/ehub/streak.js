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
  let streak = 0, forgiven = 0;
  for (let i = 0; i < 120; i++) {
    const d = shift(today, i);
    if (active.has(d)) { streak++; continue; }
    if (i === 0) continue;                                  // today is not over yet
    const w = weekdayOf(d); if (w === 0 || w === 6) continue;   // rest days
    if (forgiven < 1) { forgiven++; continue; }             // one missed weekday is forgiven
    break;
  }
  return streak;
}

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

// Remember that this member opened the hub today (at most one database write per member per day, per server instance).
const seen = new Map();
async function recordVisit(pool, userId, now = new Date()) {
  const day = lagosToday(now);
  if (seen.get(userId) === day) return;
  try { await pool.query('INSERT INTO member_days (user_id, day) VALUES ($1, $2) ON CONFLICT DO NOTHING', [userId, day]); seen.set(userId, day); }
  catch (e) { /* the table is not there yet: nothing to record */ }
}

module.exports = { computeStreak, recordVisit, streakFrom, lagosToday, openedDays };
