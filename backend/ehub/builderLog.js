const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, canActOnChapter } = require('./access');
const { randomUUID: uuidv4 } = require('crypto');   // Node's built-in

const MILESTONE_TYPES = [
  'validated_problem', 'talked_to_users', 'first_prototype',
  'first_user', 'shipped', 'completed_resource', 'other',
];

// GET  /api/v1/builder-log?userId=...  - a member's log entries, newest first
//                                         (defaults to the caller's own; viewing
//                                         someone else's is limited to the same
//                                         chapter, same as the directory)
// POST /api/v1/builder-log {body, milestoneType, evidenceUrl}
//                                       - post a new entry for yourself
//
// This is the Club's accountability loop: self-paced, no admin review
// gate (nobody supervises Club members - see the Member and Admin
// Plan). It posts immediately and feeds both the member's own journey
// view and the leaderboard.
async function handle(req, res) {
  const pool = getPool();
  const user = requireAuth(req, res);
  if (!user) return;

  if (req.method === 'GET') {
    const targetUserId = req.query.userId || user.id;

    // A member's journal is theirs. Only their chapter's admins can read someone else's.
    if (targetUserId !== user.id) {
      if (!['chapter_admin', 'super_admin'].includes(user.role)) return respondError(res, 403, 'A member\'s journal is private to them.');
      const targetResult = await pool.query('SELECT chapter_id FROM users WHERE id = $1', [targetUserId]);
      const target = targetResult.rows[0];
      if (!target) return respondError(res, 404, 'User not found');
      if (!canActOnChapter(user, target.chapter_id)) {
        return respondError(res, 403, 'You can only view log entries for members in your own chapter');
      }
    }

    const result = await pool.query(
      `SELECT id, body, milestone_type, evidence_url, created_at
       FROM builder_log_entries WHERE user_id = $1 ORDER BY created_at DESC`,
      [targetUserId]
    );
    return respondSuccess(res, 200, { data: result.rows });
  }

  if (req.method === 'POST') {
    const { body, milestoneType, evidenceUrl } = req.body || {};
    if (body && body.length > 2000) return respondError(res, 400, 'Entries can be up to 2000 characters.');
    if (evidenceUrl && evidenceUrl.length > 500) return respondError(res, 400, 'That link is too long.');
    if (evidenceUrl && !(typeof evidenceUrl === 'string' && /^https?:\/\/[^\s<>"']+$/i.test(evidenceUrl.trim()))) return respondError(res, 400, 'Please paste a web link that starts with http:// or https://');
    if (!body || !body.trim()) return respondError(res, 400, 'Please write something first.');
    if (milestoneType && !MILESTONE_TYPES.includes(milestoneType)) {
      return respondError(res, 400, `milestoneType must be one of: ${MILESTONE_TYPES.join(', ')}`);
    }

    const entryId = uuidv4();
    await pool.query(
      `INSERT INTO builder_log_entries (id, user_id, body, milestone_type, evidence_url)
       VALUES ($1, $2, $3, $4, $5)`,
      [entryId, user.id, body.trim(), milestoneType || null, evidenceUrl ? evidenceUrl.trim() : null]
    );
    return respondSuccess(res, 201, { id: entryId });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle, MILESTONE_TYPES };
