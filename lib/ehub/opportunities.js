const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { randomUUID: uuidv4 } = require('crypto');   // Node's built-in

const KINDS = ['internship', 'fellowship', 'competition', 'hackathon', 'grant', 'event', 'workshop', 'mentorship', 'collaboration', 'credits', 'perk', 'other'];
const COLUMNS = 'id, chapter_id, title, kind, organisation, description, link, location, deadline, status, created_at';

// Postgres "relation does not exist": the SQL hasn't been run yet.
const isMissingTable = (e) => e && e.code === '42P01';

function cleanLink(value) {
  if (value == null || String(value).trim() === '') return { ok: true, value: null };
  try {
    const u = new URL(String(value).trim());
    if (u.protocol === 'http:' || u.protocol === 'https:') return { ok: true, value: u.toString() };
  } catch (e) { /* fall through */ }
  return { ok: false };
}

function cleanFields(body, partial) {
  const out = {};
  const b = body || {};
  const text = (k, max) => (typeof b[k] === 'string' ? b[k].trim().slice(0, max) || null : null);
  if (!partial || 'title' in b) {
    out.title = text('title', 200);
    if (!out.title) return { error: 'A title is required' };
  }
  if (!partial || 'kind' in b) {
    if (!KINDS.includes(b.kind)) return { error: 'Pick a type for this opportunity' };
    out.kind = b.kind;
  }
  if (!partial || 'organisation' in b) out.organisation = text('organisation', 200);
  if (!partial || 'description' in b) out.description = text('description', 4000);
  if (!partial || 'location' in b) out.location = text('location', 200);
  if (!partial || 'link' in b) {
    const l = cleanLink(b.link);
    if (!l.ok) return { error: 'The link must start with http:// or https://' };
    out.link = l.value;
  }
  if (!partial || 'deadline' in b) {
    if (b.deadline == null || b.deadline === '') out.deadline = null;
    else if (/^\d{4}-\d{2}-\d{2}$/.test(b.deadline) && !isNaN(Date.parse(b.deadline))) out.deadline = b.deadline;
    else return { error: 'The deadline must be a valid date' };
  }
  return { fields: out };
}

// GET    /api/v1/opportunities                      - member: open opportunities in my chapter
// GET    /api/v1/opportunities?all=1&chapterId=...  - admin: everything in a chapter
// POST   /api/v1/opportunities {chapterId, ...}     - admin: post one
// PATCH  /api/v1/opportunities/:id {...}            - admin: edit, or {status:'archived'|'published'}
// DELETE /api/v1/opportunities/:id                  - admin: remove
async function handle(req, res, { id } = {}) {
  const pool = getPool();
  try {
    if (req.method === 'GET' && req.query.all) {
      const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
      if (!admin) return;
      if (!canActOnChapter(admin, req.query.chapterId)) {
        return respondError(res, 403, 'You can only view opportunities in your own chapter');
      }
      const r = await pool.query(
        `SELECT ${COLUMNS} FROM opportunities WHERE chapter_id = $1 ORDER BY created_at DESC`,
        [req.query.chapterId]
      );
      return respondSuccess(res, 200, { data: r.rows });
    }

    if (req.method === 'GET') {
      const user = requireAuth(req, res);
      if (!user) return;
      if (!user.chapterId) return respondSuccess(res, 200, { data: [] });
      // Published and not past its deadline; soonest deadline first, open-ended last.
      const r = await pool.query(
        `SELECT ${COLUMNS} FROM opportunities
         WHERE chapter_id = $1 AND status = 'published'
           AND (deadline IS NULL OR deadline >= CURRENT_DATE)
         ORDER BY deadline ASC NULLS LAST, created_at DESC`,
        [user.chapterId]
      );
      return respondSuccess(res, 200, { data: r.rows });
    }

    if (req.method === 'POST') {
      const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
      if (!admin) return;
      const chapterId = (req.body || {}).chapterId;
      if (!chapterId) return respondError(res, 400, 'chapterId is required');
      if (!canActOnChapter(admin, chapterId)) {
        return respondError(res, 403, 'You can only post opportunities in your own chapter');
      }
      const { fields, error } = cleanFields(req.body, false);
      if (error) return respondError(res, 400, error);
      const oppId = uuidv4();
      await pool.query(
        `INSERT INTO opportunities (id, chapter_id, posted_by, title, kind, organisation, description, link, location, deadline)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [oppId, chapterId, admin.id, fields.title, fields.kind, fields.organisation, fields.description, fields.link, fields.location, fields.deadline]
      );
      return respondSuccess(res, 201, { id: oppId });
    }

    if ((req.method === 'PATCH' || req.method === 'DELETE') && id) {
      const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
      if (!admin) return;
      const found = await pool.query('SELECT chapter_id FROM opportunities WHERE id = $1', [id]);
      if (found.rows.length === 0) return respondError(res, 404, 'Opportunity not found');
      if (!canActOnChapter(admin, found.rows[0].chapter_id)) {
        return respondError(res, 403, 'You can only manage opportunities in your own chapter');
      }

      if (req.method === 'DELETE') {
        await pool.query('DELETE FROM opportunities WHERE id = $1', [id]);
        return respondSuccess(res, 200, { ok: true });
      }

      const body = req.body || {};
      const { fields, error } = cleanFields(body, true);
      if (error) return respondError(res, 400, error);
      if ('status' in body) {
        if (!['published', 'archived'].includes(body.status)) return respondError(res, 400, 'Invalid status');
        fields.status = body.status;
      }
      const keys = Object.keys(fields);
      if (keys.length === 0) return respondError(res, 400, 'Nothing to update');
      const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(', ');
      await pool.query(
        `UPDATE opportunities SET ${sets}, updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
        [id, ...keys.map(k => fields[k])]
      );
      return respondSuccess(res, 200, { ok: true });
    }

    return respondError(res, 404, 'Not found');
  } catch (e) {
    if (isMissingTable(e)) {
      if (req.method === 'GET' && !req.query.all) return respondSuccess(res, 200, { data: [] });
      return respondError(res, 503, "Opportunities aren't switched on yet. Run backend/opportunities_v1.sql first.");
    }
    throw e;
  }
}

module.exports = { handle };
