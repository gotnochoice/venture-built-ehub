const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');

// POST /api/v1/attendance {sessionId}      - check yourself in (what scanning
//                                             the session's QR code does)
// GET  /api/v1/attendance?sessionId=...    - admin: who's checked in
async function handle(req, res) {
  const pool = getPool();

  if (req.method === 'POST') {
    const user = requireAuth(req, res);
    if (!user) return;

    const { sessionId } = req.body || {};
    if (!sessionId) return respondError(res, 400, 'sessionId is required');

    const sessionResult = await pool.query(
      'SELECT id, starts_at, ends_at, title FROM sessions WHERE id = $1',
      [sessionId]
    );
    const session = sessionResult.rows[0];
    if (!session) return respondError(res, 404, 'Session not found');

    // A generous window around the session's scheduled time - open 20
    // minutes early (people arrive before start), closes 3 hours after
    // start if no end time is set, or 30 minutes past the actual end.
    // Keeps someone from checking in days later off an old QR without
    // needing a rotating code.
    const now = Date.now();
    const startsAt = new Date(session.starts_at).getTime();
    const windowEnd = session.ends_at
      ? new Date(session.ends_at).getTime() + 30 * 60 * 1000
      : startsAt + 3 * 60 * 60 * 1000;
    if (now < startsAt - 20 * 60 * 1000 || now > windowEnd) {
      return respondError(res, 403, 'Check-in isn\'t open for this session right now');
    }

    await pool.query(
      `INSERT INTO attendance (session_id, user_id) VALUES ($1, $2)
       ON CONFLICT (session_id, user_id) DO NOTHING`,
      [sessionId, user.id]
    );
    return respondSuccess(res, 201, { sessionId, title: session.title });
  }

  if (req.method === 'GET') {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;

    const { sessionId } = req.query;
    if (!sessionId) return respondError(res, 400, 'sessionId is required');

    const sessionResult = await pool.query('SELECT chapter_id FROM sessions WHERE id = $1', [sessionId]);
    const session = sessionResult.rows[0];
    if (!session) return respondError(res, 404, 'Session not found');
    if (session.chapter_id && !canActOnChapter(admin, session.chapter_id)) {
      return respondError(res, 403, 'You can only view attendance in your own chapter');
    }

    const result = await pool.query(
      `SELECT u.id, u.first_name, u.last_name, a.checked_in_at
       FROM attendance a JOIN users u ON u.id = a.user_id
       WHERE a.session_id = $1 ORDER BY a.checked_in_at ASC`,
      [sessionId]
    );
    return respondSuccess(res, 200, { data: result.rows });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
