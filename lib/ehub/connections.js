const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');
const { v4: uuidv4 } = require('uuid');

// POST /api/v1/connections                     - send a connect request
// GET  /api/v1/connections?box=received|sent    - list requests (defaults to received)
// POST /api/v1/connections/:id/respond          - accept or decline a received request
async function handle(req, res, { id, sub }) {
  const pool = getPool();
  const user = requireAuth(req, res);
  if (!user) return;

  if (req.method === 'POST' && id && sub === 'respond') {
    const { status } = req.body || {};
    if (!['accepted', 'declined'].includes(status)) {
      return respondError(res, 400, 'status must be accepted or declined');
    }
    const result = await pool.query(
      `UPDATE connections SET status = $1 WHERE id = $2 AND recipient_id = $3 RETURNING id, status`,
      [status, id, user.id]
    );
    if (!result.rows[0]) return respondError(res, 404, 'Request not found');
    return respondSuccess(res, 200, { data: result.rows[0] });
  }

  if (req.method === 'POST' && !id) {
    const { recipientId, message } = req.body || {};
    if (!recipientId) return respondError(res, 400, 'recipientId is required');
    if (recipientId === user.id) return respondError(res, 400, "You can't connect with yourself");

    const connectionId = uuidv4();
    try {
      await pool.query(
        'INSERT INTO connections (id, requester_id, recipient_id, message) VALUES ($1, $2, $3, $4)',
        [connectionId, user.id, recipientId, message || null]
      );
    } catch (err) {
      if (err.code === '23505') { // unique_violation: already requested this person
        return respondError(res, 409, 'You already sent a request to this person');
      }
      throw err;
    }
    return respondSuccess(res, 201, { id: connectionId, status: 'pending' });
  }

  if (req.method === 'GET' && !id) {
    const box = req.query.box === 'sent' ? 'sent' : 'received';
    const column = box === 'sent' ? 'requester_id' : 'recipient_id';
    const otherColumn = box === 'sent' ? 'recipient_id' : 'requester_id';

    const result = await pool.query(
      `SELECT c.id, c.message, c.status, c.created_at,
              u.id AS other_user_id, u.first_name, u.last_name, u.email
       FROM connections c
       JOIN users u ON u.id = c.${otherColumn}
       WHERE c.${column} = $1
       ORDER BY c.created_at DESC`,
      [user.id]
    );
    return respondSuccess(res, 200, { data: result.rows });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
