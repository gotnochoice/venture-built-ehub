const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, canActOnChapter } = require('./access');
const { hasColumns } = require('./schemaCheck');
const { forget } = require('./suspension');

// POST /api/v1/reports {targetUserId, kind, reason, details}   - any member reports a profile or chat
// GET  /api/v1/reports?chapterId=&status=open|all             - admin: reports in a chapter
// GET  /api/v1/reports?chapterId=&suspended=1                 - admin: suspended members
// POST /api/v1/reports {action, ...}                          - admin moderation:
//        resolve / dismiss {id, note}
//        suspend {userId, reason} / unsuspend {userId}
//        remove-photo {userId} / clear-profile {userId}
//
// Reporters stay anonymous to the person they report; admins see who
// reported. Chapter admins only act inside their chapter and never on
// other admins; nobody can suspend a super admin.

const REASONS = ['harassment', 'inappropriate', 'spam', 'impersonation', 'safety', 'other'];
const KINDS = ['profile', 'messages', 'project', 'room_message'];
const DAILY_LIMIT = 10;
const ADMIN_ROLES = ['chapter_admin', 'super_admin'];

async function ready(pool) {
  return hasColumns(pool, 'reports', ['id', 'evidence', 'status']);
}

async function logAction(pool, adminId, action, targetUserId, reportId, note) {
  await pool.query(
    'INSERT INTO moderation_log (admin_id, action, target_user_id, report_id, note) VALUES ($1, $2, $3, $4, $5)',
    [adminId, action, targetUserId || null, reportId || null, note || null]
  );
}

async function loadTarget(pool, userId) {
  const r = await pool.query('SELECT id, role, chapter_id, first_name, last_name FROM users WHERE id = $1', [userId]);
  return r.rows[0] || null;
}

// Can this admin moderate this member?
function mayModerate(admin, target) {
  if (!target) return 'Member not found';
  if (target.id === admin.id) return 'You can\'t do that to your own account';
  if (target.role === 'super_admin') return 'Super admins can\'t be moderated here';
  if (target.role === 'chapter_admin' && admin.role !== 'super_admin') return 'Only a super admin can act on a chapter admin';
  if (!canActOnChapter(admin, target.chapter_id)) return 'You can only act on members in your own chapter';
  return null;
}

async function handle(req, res) {
  const pool = getPool();
  const user = requireAuth(req, res);
  if (!user) return;
  if (!(await ready(pool))) return respondError(res, 503, 'Reporting isn\'t switched on yet. Please contact the Venture Built team directly.');

  const body = req.body || {};
  const isAdmin = ADMIN_ROLES.includes(user.role);

  // ---- member: file a report ----
  if (req.method === 'POST' && !body.action) {
    const { targetUserId, kind, reason } = body;
    const details = (body.details || '').toString().trim().slice(0, 1000) || null;
    if (!targetUserId || !KINDS.includes(kind) || !REASONS.includes(reason)) {
      return respondError(res, 400, 'Please choose a reason.');
    }
    if (targetUserId === user.id) return respondError(res, 400, 'You can\'t report yourself.');
    const target = await loadTarget(pool, targetUserId);
    if (!target) return respondError(res, 404, 'Member not found');

    // Only people you could actually have seen: same chapter, or a connection.
    // (A room message is checked against the room instead, below.)
    const connected = await pool.query(
      `SELECT 1 FROM connections WHERE status = 'accepted'
         AND ((requester_id = $1 AND recipient_id = $2) OR (requester_id = $2 AND recipient_id = $1))`,
      [user.id, targetUserId]
    );
    if (kind !== 'room_message' && target.chapter_id !== user.chapterId && connected.rows.length === 0) {
      return respondError(res, 403, 'You can only report members you can see in the hub.');
    }

    const recent = await pool.query(
      `SELECT COUNT(*)::int AS n FROM reports WHERE reporter_id = $1 AND created_at > NOW() - INTERVAL '1 day'`,
      [user.id]
    );
    if (recent.rows[0].n >= DAILY_LIMIT) return respondError(res, 429, 'You\'ve sent a lot of reports today. Please contact the team directly.');

    // Snapshot the evidence now, so it survives later edits or deletes.
    let evidence = null;
    if (kind === 'messages') {
      const m = await pool.query(
        `SELECT sender_id, body, created_at FROM messages
         WHERE pod_id IS NULL AND ((sender_id = $1 AND recipient_id = $2) OR (sender_id = $2 AND recipient_id = $1))
         ORDER BY created_at DESC LIMIT 30`,
        [user.id, targetUserId]
      );
      evidence = { messages: m.rows.reverse().map(x => ({ from: x.sender_id === targetUserId ? 'reported' : 'reporter', body: x.body, at: x.created_at })) };
    } else if (kind === 'room_message') {
      // The message plus the conversation just before it, so an admin sees context.
      if (!/^[0-9a-f-]{36}$/i.test(String(body.messageId || ''))) return respondError(res, 404, 'Message not found');
      const mm = await pool.query(
        `SELECT m.id, m.room_id, m.sender_id, m.created_at, m.body, r.name AS room_name
         FROM forum_messages m JOIN forum_rooms r ON r.id = m.room_id
         WHERE m.id = $1 AND (r.chapter_id IS NULL OR r.chapter_id = $2::uuid)`,
        [body.messageId, user.chapterId || null]
      );
      const msg = mm.rows[0];
      if (!msg || msg.sender_id !== targetUserId) return respondError(res, 404, 'Message not found');
      const ctx = await pool.query(
        `SELECT m.id, m.sender_id, m.body, m.created_at, u.first_name
         FROM forum_messages m JOIN users u ON u.id = m.sender_id
         WHERE m.room_id = $1 AND m.created_at <= (SELECT created_at FROM forum_messages WHERE id = $2)
         ORDER BY m.created_at DESC LIMIT 12`,
        [msg.room_id, msg.id]
      );
      evidence = {
        room: msg.room_name,
        messageId: msg.id,
        messages: ctx.rows.reverse().map(x => ({
          id: x.id, name: x.first_name, from: x.id === msg.id ? 'reported' : 'other', body: x.body, at: x.created_at,
        })),
      };
    } else if (kind === 'project') {
      const pj = await pool.query(
        'SELECT id, owner_id, name, summary, problem, building, links, image_url FROM projects WHERE id = $1',
        [body.projectId]
      );
      if (!pj.rows[0] || pj.rows[0].owner_id !== targetUserId) return respondError(res, 404, 'Project not found');
      evidence = { project: pj.rows[0] };
    } else {
      const p = await pool.query(
        'SELECT bio, what_building, looking_for, profile_image_url, skills FROM profiles WHERE user_id = $1',
        [targetUserId]
      );
      evidence = { profile: p.rows[0] || null };
    }

    // One open report per reporter/target/kind: update it rather than pile up.
    const existing = await pool.query(
      `SELECT id FROM reports WHERE reporter_id = $1 AND target_user_id = $2 AND kind = $3 AND status = 'open'
         AND ($4::text IS NULL OR evidence->>'messageId' = $4) LIMIT 1`,
      [user.id, targetUserId, kind, kind === 'room_message' ? String(body.messageId) : null]
    );
    if (existing.rows[0]) {
      await pool.query(
        'UPDATE reports SET reason = $1, details = COALESCE($2, details), evidence = $3, created_at = NOW() WHERE id = $4',
        [reason, details, JSON.stringify(evidence), existing.rows[0].id]
      );
    } else {
      await pool.query(
        `INSERT INTO reports (reporter_id, target_user_id, chapter_id, kind, reason, details, evidence)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [user.id, targetUserId, target.chapter_id, kind, reason, details, JSON.stringify(evidence)]
      );
    }
    return respondSuccess(res, 201, { ok: true });
  }

  if (!isAdmin) return respondError(res, 403, 'Forbidden');

  // ---- admin: lists ----
  if (req.method === 'GET') {
    const { chapterId } = req.query;
    if (!chapterId) return respondError(res, 400, 'chapterId is required');
    if (!canActOnChapter(user, chapterId)) return respondError(res, 403, 'You can only view your own chapter');

    if (req.query.suspended) {
      const r = await pool.query(
        `SELECT u.id, u.first_name, u.last_name, u.email, u.role, u.suspended_at, u.suspended_reason,
                a.first_name AS by_first, a.last_name AS by_last
         FROM users u LEFT JOIN users a ON a.id = u.suspended_by
         WHERE u.chapter_id = $1 AND u.suspended_at IS NOT NULL ORDER BY u.suspended_at DESC`,
        [chapterId]
      );
      return respondSuccess(res, 200, { data: r.rows });
    }

    const onlyOpen = req.query.status !== 'all';
    const r = await pool.query(
      `SELECT r.id, r.kind, r.reason, r.details, r.evidence, r.status, r.admin_note, r.created_at, r.resolved_at,
              t.id AS target_id, t.first_name AS target_first, t.last_name AS target_last, t.role AS target_role,
              t.suspended_at AS target_suspended_at,
              rp.first_name AS reporter_first, rp.last_name AS reporter_last,
              (SELECT COUNT(*)::int FROM reports x WHERE x.target_user_id = t.id) AS target_report_count
       FROM reports r
       JOIN users t ON t.id = r.target_user_id
       LEFT JOIN users rp ON rp.id = r.reporter_id
       WHERE r.chapter_id = $1 ${onlyOpen ? "AND r.status = 'open'" : ''}
       ORDER BY r.created_at DESC LIMIT 200`,
      [chapterId]
    );
    return respondSuccess(res, 200, { data: r.rows });
  }

  // ---- admin: actions ----
  if (req.method === 'POST') {
    const { action } = body;
    const note = (body.note || body.reason || '').toString().trim().slice(0, 500) || null;

    if (action === 'resolve' || action === 'dismiss') {
      const rep = await pool.query('SELECT id, chapter_id, target_user_id FROM reports WHERE id = $1', [body.id]);
      const report = rep.rows[0];
      if (!report) return respondError(res, 404, 'Report not found');
      if (!canActOnChapter(user, report.chapter_id)) return respondError(res, 403, 'You can only act on your own chapter');
      await pool.query(
        `UPDATE reports SET status = $1, admin_note = $2, resolved_by = $3, resolved_at = NOW() WHERE id = $4`,
        [action === 'resolve' ? 'resolved' : 'dismissed', note, user.id, report.id]
      );
      await logAction(pool, user.id, action, report.target_user_id, report.id, note);
      return respondSuccess(res, 200, { ok: true });
    }

    if (['suspend', 'unsuspend', 'remove-photo', 'clear-profile'].includes(action)) {
      const target = await loadTarget(pool, body.userId);
      const problem = mayModerate(user, target);
      if (problem) return respondError(res, 403, problem);

      if (action === 'suspend') {
        await pool.query('UPDATE users SET suspended_at = NOW(), suspended_reason = $1, suspended_by = $2 WHERE id = $3', [note, user.id, target.id]);
      } else if (action === 'unsuspend') {
        await pool.query('UPDATE users SET suspended_at = NULL, suspended_reason = NULL, suspended_by = NULL WHERE id = $1', [target.id]);
      } else if (action === 'remove-photo') {
        await pool.query('UPDATE profiles SET profile_image_url = NULL, updated_at = NOW() WHERE user_id = $1', [target.id]);
      } else if (action === 'clear-profile') {
        const extra = (await hasColumns(pool, 'profiles', ['linkedin_url', 'website_url'])) ? ', linkedin_url = NULL, website_url = NULL' : '';
        await pool.query(`UPDATE profiles SET bio = NULL, what_building = NULL, looking_for = NULL${extra}, updated_at = NOW() WHERE user_id = $1`, [target.id]);
      }
      forget(target.id);
      await logAction(pool, user.id, action, target.id, body.reportId || null, note);
      return respondSuccess(res, 200, { ok: true });
    }

    return respondError(res, 400, 'Unknown action');
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
