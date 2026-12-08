const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');
const { randomUUID: uuidv4 } = require('crypto');   // Node's built-in

// Privacy: never return other members' email addresses to members - people
// reach each other through co-builder requests and Messages, not inboxes.
// (Admin-only endpoints still include email for admissions and support.)
async function getMyVenture(pool, userId) {
  const result = await pool.query(
    `SELECT v.id, v.cohort_id, v.name, v.tagline, v.description, v.stage
     FROM ventures v
     JOIN venture_members vm ON vm.venture_id = v.id
     WHERE vm.user_id = $1`,
    [userId]
  );
  return result.rows[0] || null;
}

// GET  /api/v1/ventures - my venture (if any), its team, and co-builders I
//                          could add (people I'm connected with who aren't
//                          already on the team)
// POST /api/v1/ventures {action:'create', ...}      - start a venture in my cohort
// POST /api/v1/ventures {action:'update', ...}       - edit my venture's profile
// POST /api/v1/ventures {action:'add-member', userId} - add an accepted
//                          co-builder connection onto my venture's team
async function handle(req, res) {
  const pool = getPool();
  const user = requireAuth(req, res);
  if (!user) return;

  if (req.method === 'GET') {
    const venture = await getMyVenture(pool, user.id);
    if (!venture) {
      return respondSuccess(res, 200, { data: { venture: null, members: [], availableToAdd: [] } });
    }

    const members = await pool.query(
      `SELECT u.id, u.first_name, u.last_name, vm.role
       FROM venture_members vm JOIN users u ON u.id = vm.user_id
       WHERE vm.venture_id = $1 ORDER BY vm.created_at ASC`,
      [venture.id]
    );

    // Accepted connections of mine who aren't already on this venture -
    // the pool of co-builders I could pull onto the team.
    const available = await pool.query(
      `SELECT u.id, u.first_name, u.last_name
       FROM connections c
       JOIN users u ON u.id = CASE WHEN c.requester_id = $1 THEN c.recipient_id ELSE c.requester_id END
       WHERE (c.requester_id = $1 OR c.recipient_id = $1)
         AND c.status = 'accepted'
         AND u.id NOT IN (SELECT user_id FROM venture_members WHERE venture_id = $2)`,
      [user.id, venture.id]
    );

    return respondSuccess(res, 200, { data: { venture, members: members.rows, availableToAdd: available.rows } });
  }

  if (req.method === 'POST' && (req.body || {}).action === 'create') {
    const existing = await getMyVenture(pool, user.id);
    if (existing) return respondError(res, 409, "You're already on a venture");

    const membership = await pool.query(
      `SELECT cohort_id FROM memberships WHERE user_id = $1 AND status = 'admitted' LIMIT 1`,
      [user.id]
    );
    const cohortId = membership.rows[0]?.cohort_id;
    if (!cohortId) return respondError(res, 403, 'You need to be in a cohort to start a venture');

    const { name, tagline, description, stage } = req.body || {};
    if (!name) return respondError(res, 400, 'name is required');

    const ventureId = uuidv4();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        'INSERT INTO ventures (id, cohort_id, name, tagline, description, stage) VALUES ($1, $2, $3, $4, $5, $6)',
        [ventureId, cohortId, name, tagline || null, description || null, stage || null]
      );
      await client.query(
        'INSERT INTO venture_members (id, venture_id, user_id, role) VALUES ($1, $2, $3, $4)',
        [uuidv4(), ventureId, user.id, 'Founder']
      );
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    return respondSuccess(res, 201, { id: ventureId, name });
  }

  if (req.method === 'POST' && (req.body || {}).action === 'update') {
    const venture = await getMyVenture(pool, user.id);
    if (!venture) return respondError(res, 404, "You're not on a venture yet");

    const { name, tagline, description, stage } = req.body || {};
    const result = await pool.query(
      `UPDATE ventures SET
         name = COALESCE($1, name),
         tagline = COALESCE($2, tagline),
         description = COALESCE($3, description),
         stage = COALESCE($4, stage)
       WHERE id = $5 RETURNING id, name, tagline, description, stage`,
      [name || null, tagline ?? null, description ?? null, stage ?? null, venture.id]
    );
    return respondSuccess(res, 200, { data: result.rows[0] });
  }

  if (req.method === 'POST' && (req.body || {}).action === 'add-member') {
    const venture = await getMyVenture(pool, user.id);
    if (!venture) return respondError(res, 404, "You're not on a venture yet");

    const { userId } = req.body || {};
    if (!userId) return respondError(res, 400, 'userId is required');

    const connected = await pool.query(
      `SELECT 1 FROM connections
       WHERE status = 'accepted'
         AND ((requester_id = $1 AND recipient_id = $2) OR (requester_id = $2 AND recipient_id = $1))`,
      [user.id, userId]
    );
    if (connected.rows.length === 0) {
      return respondError(res, 403, 'You can only add accepted co-builder connections to your venture');
    }

    try {
      await pool.query(
        'INSERT INTO venture_members (id, venture_id, user_id, role) VALUES ($1, $2, $3, $4)',
        [uuidv4(), venture.id, userId, 'Co-builder']
      );
    } catch (err) {
      if (err.code === '23505') return respondError(res, 409, 'Already on this venture');
      throw err;
    }
    return respondSuccess(res, 201, { ventureId: venture.id, userId });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
