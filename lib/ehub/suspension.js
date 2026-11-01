// Suspended accounts are blocked on the server for every API call (not just
// hidden in the UI). Looked up per user and cached briefly so the chat's
// frequent polling doesn't turn into a database query every time.
const { hasColumns } = require('./schemaCheck');

const cache = new Map(); // userId -> { suspended, at }
const TTL_MS = 30000;

async function isSuspended(pool, userId) {
  if (!userId) return false;
  const hit = cache.get(userId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.suspended;
  if (!(await hasColumns(pool, 'users', ['suspended_at']))) return false;
  let suspended = false;
  try {
    const r = await pool.query('SELECT suspended_at FROM users WHERE id = $1', [userId]);
    suspended = !!(r.rows[0] && r.rows[0].suspended_at);
  } catch (e) {
    suspended = false;
  }
  cache.set(userId, { suspended, at: Date.now() });
  return suspended;
}

function forget(userId) { cache.delete(userId); }

const SUSPENDED_MESSAGE = 'Your account is suspended. If you think this is a mistake, contact the Venture Built team.';

module.exports = { isSuspended, forget, SUSPENDED_MESSAGE };
