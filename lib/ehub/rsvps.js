const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { randomUUID: uuidv4 } = require('crypto');   // Node's built-in

// A network-scope session (webinar) is open to any logged-in user.
// A chapter-scope session (masterclass) needs the user to either be
// an admitted member of that session's cohort, or a chapter_admin/
// super_admin who can act on that chapter.
async function canRsvp(pool, user, session) {
  if (session.scope === 'network') return true;
  if (['chapter_admin', 'super_admin'].includes(user.role) && canActOnChapter(user, session.chapter_id)) {
    return true;
  }
  const membership = await pool.query(
    'SELECT 1 FROM memberships WHERE cohort_id = $1 AND user_id = $2 AND status = $3',
    [session.cohort_id, user.id, 'admitted']
  );
  return membership.rows.length > 0;
}

// POST /api/v1/rsvps               - RSVP (or cancel) to a session
// GET  /api/v1/rsvps?sessionId=... - who's going (admin of that chapter, or super_admin)
async function handle(req, res) {
  const pool = getPool();

  if (req.method === 'POST') {
    const user = requireAuth(req, res);
    if (!user) return;

    const { sessionId, status } = req.body || {};
    if (!sessionId) return respondError(res, 400, 'sessionId is required');
    const rsvpStatus = status === 'cancelled' ? 'cancelled' : 'going';

    const sessionResult = await pool.query('SELECT * FROM sessions WHERE id = $1', [sessionId]);
    const session = sessionResult.rows[0];
    if (!session) return respondError(res, 404, 'Session not found');

    const allowed = await canRsvp(pool, user, session);
    if (!allowed) {
      return respondError(res, 403, 'You need to be part of this cohort to RSVP to this session');
    }

    await pool.query(
      `INSERT INTO rsvps (id, session_id, user_id, status) VALUES ($1, $2, $3, $4)
       ON CONFLICT (session_id, user_id) DO UPDATE SET status = $4`,
      [uuidv4(), sessionId, user.id, rsvpStatus]
    );

    return respondSuccess(res, 201, { sessionId, status: rsvpStatus });
  }

  if (req.method === 'GET') {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;

    const { sessionId } = req.query;
    if (!sessionId) return respondError(res, 400, 'sessionId is required');

    const sessionResult = await pool.query('SELECT chapter_id FROM sessions WHERE id = $1', [sessionId]);
    const session = sessionResult.rows[0];
    if (!session) return respondError(res, 404, 'Session not found');
    if (!canActOnChapter(admin, session.chapter_id)) {
      return respondError(res, 403, 'You can only view RSVPs in your own chapter');
    }

    const result = await pool.query(
      `SELECT u.first_name, u.last_name, u.email
       FROM rsvps r JOIN users u ON u.id = r.user_id
       WHERE r.session_id = $1 AND r.status = 'going'
       ORDER BY r.created_at ASC`,
      [sessionId]
    );
    return respondSuccess(res, 200, { data: result.rows });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
