// The day streak: how many days in a row a member has been active in the hub.
//
// A day counts when the member did ANY of: opened the hub (member_days), wrote a Builder Log entry, finished a Learn video,
// checked in to a session, handed in work, marked a video watched or a reading read, wrote the weekly check-in, or posted in
// Community. Days are Lagos days. Three kindnesses so a streak does not vanish for no good reason:
//   - today never breaks it (the day is not over),
//   - Saturday and Sunday are rest days: missing them costs nothing,
//   - one missed weekday is forgiven.
// Two missed weekdays in a row end it.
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

async function computeStreak(pool, userId, now = new Date()) {
  return streakFrom(await activeDays(pool, userId), lagosToday(now));
}

// Remember that this member opened the hub today (at most one database write per member per day, per server instance).
const seen = new Map();
async function recordVisit(pool, userId, now = new Date()) {
  const day = lagosToday(now);
  if (seen.get(userId) === day) return;
  try { await pool.query('INSERT INTO member_days (user_id, day) VALUES ($1, $2) ON CONFLICT DO NOTHING', [userId, day]); seen.set(userId, day); }
  catch (e) { /* the table is not there yet: nothing to record */ }
}

module.exports = { computeStreak, recordVisit, streakFrom, lagosToday };
