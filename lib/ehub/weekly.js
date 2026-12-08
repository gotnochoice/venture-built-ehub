const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');
const { hasColumns } = require('./schemaCheck');
const privacy = require('./privacy');

// The "This week" card on the dashboard: one prompt a week, everyone answers in a line, and others can cheer.
//   GET  /api/v1/weekly                         this week's prompt, my answer, my streak, a few answers from others
//   POST /api/v1/weekly {action:'answer', body}   save (or change) my answer for this week
//   POST /api/v1/weekly {action:'cheer', userId}  cheer someone's answer this week
// Needs database/migrations/engage_v1.sql; before that it says so and the card stays hidden.

const NOT_READY = 'The weekly check-in is not switched on yet.';
const PROMPTS = [
  'What are you building or learning this week? One line.',
  'What is one thing you finished this week, however small?',
  'Who have you talked to about your idea this week, and what did they say?',
  'What is blocking you right now? Someone here may be able to help.',
  'What is one thing you will ship before next Monday?',
  'What did you try that did not work, and what did you learn?',
  'Name one person you would love an intro to. Why them?',
  'What problem did you notice this week that someone should solve?',
  'What is the best thing you read, watched or heard this week?',
  'What is one skill you want to get better at this month?',
  'What would make this week a win for you?',
  'Show us something you made this week. A line is enough.',
  'What is the hardest question about your idea right now?',
  'What did you do this week that scared you a little?',
  'What is one thing you need from this community?',
  'What is one thing you can offer someone here this week?',
];

// ISO week key for a date, e.g. 2026-W46 (UTC).
function weekKey(date = new Date()) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}
function promptFor(key) {
  const [y, w] = key.split('-W').map(Number);
  return PROMPTS[((y * 53 + w) % PROMPTS.length + PROMPTS.length) % PROMPTS.length];
}
// Consecutive weeks answered, counting back from this week (or last week if this week is still open).
function streakOf(keys, now = new Date()) {
  const have = new Set(keys);
  let d = new Date(now);
  if (!have.has(weekKey(d))) d = new Date(d.getTime() - 7 * 86400000);
  let n = 0;
  while (have.has(weekKey(d))) { n++; d = new Date(d.getTime() - 7 * 86400000); }
  return n;
}

const clean = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

async function ready(pool) {
  return hasColumns(pool, 'weekly_checkins', ['user_id', 'week_key', 'body']) && hasColumns(pool, 'weekly_cheers', ['week_key', 'author_id', 'cheerer_id']);
}

async function handle(req, res) {
  const user = requireAuth(req, res); if (!user) return;
  const pool = getPool();
  try {
    if (!(await ready(pool))) return respondError(res, 503, NOT_READY);
    const key = weekKey();

    if (req.method === 'GET') {
      const mine = (await pool.query('SELECT body FROM weekly_checkins WHERE user_id = $1 AND week_key = $2', [user.id, key])).rows[0] || null;
      const keys = (await pool.query('SELECT week_key FROM weekly_checkins WHERE user_id = $1 ORDER BY week_key DESC LIMIT 60', [user.id])).rows.map(r => r.week_key);
      const canSuspend = await hasColumns(pool, 'users', ['suspended_at']);
      const privReady = await privacy.ready(pool);
      const peers = `u.chapter_id = $2 AND u.id <> $1 ${canSuspend ? 'AND u.suspended_at IS NULL' : ''}
        ${privReady ? privacy.notBlockedSql('$1', 'u.id') : ''}
        ${privReady ? privacy.visibleSql('u.id', `EXISTS (SELECT 1 FROM connections c WHERE c.status = 'accepted' AND ((c.requester_id = $1 AND c.recipient_id = u.id) OR (c.requester_id = u.id AND c.recipient_id = $1)))`) : ''}`;
      const recent = (await pool.query(
        `SELECT u.id, u.first_name, left(u.last_name, 1) AS last_initial, w.body, w.created_at,
                (SELECT COUNT(*)::int FROM weekly_cheers c WHERE c.week_key = w.week_key AND c.author_id = u.id) AS cheers,
                EXISTS (SELECT 1 FROM weekly_cheers c WHERE c.week_key = w.week_key AND c.author_id = u.id AND c.cheerer_id = $1) AS cheered
         FROM weekly_checkins w JOIN users u ON u.id = w.user_id
         WHERE w.week_key = $3 AND ${peers}
         ORDER BY w.created_at DESC LIMIT 6`, [user.id, user.chapterId, key])).rows;
      const count = (await pool.query(
        `SELECT COUNT(*)::int AS n FROM weekly_checkins w JOIN users u ON u.id = w.user_id WHERE w.week_key = $2 AND u.chapter_id = $1`, [user.chapterId, key])).rows[0].n;
      const myCheers = (await pool.query('SELECT COUNT(*)::int AS n FROM weekly_cheers WHERE author_id = $1 AND week_key = $2', [user.id, key])).rows[0].n;
      return respondSuccess(res, 200, { data: { weekKey: key, prompt: promptFor(key), mine: mine && mine.body, streak: streakOf(keys), count, myCheers,
        recent: recent.map(r => ({ userId: r.id, name: `${r.first_name} ${r.last_initial || ''}`.trim(), body: r.body, cheers: r.cheers, cheered: r.cheered })) } });
    }

    if (req.method === 'POST') {
      const body = req.body || {};
      if (body.action === 'answer') {
        const text = clean(body.body, 200);
        if (text.length < 3) return respondError(res, 400, 'Write a few words, one line is enough.');
        await pool.query(
          `INSERT INTO weekly_checkins (user_id, week_key, body) VALUES ($1, $2, $3)
           ON CONFLICT (user_id, week_key) DO UPDATE SET body = EXCLUDED.body, updated_at = NOW()`, [user.id, key, text]);
        return respondSuccess(res, 201, { ok: true });
      }
      if (body.action === 'cheer') {
        if (!body.userId || body.userId === user.id) return respondError(res, 400, 'Pick someone else\'s answer to cheer.');
        const t = (await pool.query(
          `SELECT 1 FROM weekly_checkins w JOIN users u ON u.id = w.user_id WHERE w.user_id = $1 AND w.week_key = $2 AND u.chapter_id = $3`, [body.userId, key, user.chapterId])).rows[0];
        if (!t) return respondError(res, 404, 'That answer is not here any more.');
        await pool.query(`INSERT INTO weekly_cheers (week_key, author_id, cheerer_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`, [key, body.userId, user.id]);
        return respondSuccess(res, 201, { ok: true });
      }
    }
    return respondError(res, 404, 'Not found');
  } catch (error) {
    if (error && error.code === '42P01') return respondError(res, 503, NOT_READY);
    throw error;
  }
}

module.exports = { handle, weekKey, promptFor, streakOf };
