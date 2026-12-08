const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { randomUUID: uuidv4 } = require('crypto');
const STARTER = require('./toolsSeed');
const { postUpdate } = require('./updates');

// Build tools (needs database/migrations/tools_v1.sql).
// GET    /api/v1/tools                         - member: published tools in my chapter
// GET    /api/v1/tools?all=1&chapterId=..&status=pending|published|declined|archived   - admin
// POST   /api/v1/tools {chapterId, name, ...}   - admin: add a tool (goes live straight away)
// POST   /api/v1/tools {action:'suggest', name, link, summary, category, price}   - member: suggest one (waits for the team)
// PATCH  /api/v1/tools/:id {...}                - admin: edit, or {status:'published'|'declined'|'archived'}
// DELETE /api/v1/tools/:id                      - admin: remove

const CATEGORIES = ['design', 'no_code', 'code', 'ai', 'marketing', 'payments', 'hosting', 'data', 'productivity', 'other'];
const PRICES = ['free', 'freemium', 'paid'];
const STATUSES = ['published', 'pending', 'declined', 'archived'];
const SUGGESTIONS_PER_DAY = 5;
const COLUMNS = 'id, chapter_id, name, category, price, summary, price_note, student_deal, link, status, suggested_by, created_at';
const isMissingTable = (e) => e && e.code === '42P01';

// Same as database/migrations/tools_v1.sql, so the admin can switch the page on with one button (no SQL editor needed).
const SETUP_SQL = [
  `CREATE TABLE IF NOT EXISTS tools (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    chapter_id UUID NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    category VARCHAR(30) NOT NULL,
    price VARCHAR(10) NOT NULL,
    summary VARCHAR(240) NOT NULL,
    price_note VARCHAR(160),
    student_deal BOOLEAN NOT NULL DEFAULT FALSE,
    link TEXT NOT NULL,
    status VARCHAR(12) NOT NULL DEFAULT 'published',
    suggested_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS idx_tools_chapter ON tools (chapter_id, status, category)`,
];

function cleanLink(value) {
  try { const u = new URL(String(value || '').trim()); if (u.protocol === 'http:' || u.protocol === 'https:') return u.toString(); } catch (e) { /* fall through */ }
  return null;
}

function clean(body, partial) {
  const b = body || {}, out = {};
  const text = (k, max) => (typeof b[k] === 'string' ? b[k].trim().slice(0, max) : '');
  if (!partial || 'name' in b) { out.name = text('name', 120); if (!out.name) return { error: 'Give the tool a name.' }; }
  if (!partial || 'category' in b) { if (!CATEGORIES.includes(b.category)) return { error: 'Pick a category.' }; out.category = b.category; }
  if (!partial || 'price' in b) { if (!PRICES.includes(b.price)) return { error: 'Say whether it is free, free to start or paid.' }; out.price = b.price; }
  if (!partial || 'summary' in b) { out.summary = text('summary', 240); if (out.summary.length < 8) return { error: 'Add one line on what it is good for.' }; }
  if (!partial || 'link' in b) { const l = cleanLink(b.link); if (!l) return { error: 'The link must start with http:// or https://' }; out.link = l; }
  if (!partial || 'priceNote' in b) out.price_note = text('priceNote', 160) || null;
  if (!partial || 'studentDeal' in b) out.student_deal = b.studentDeal === true;
  return { fields: out };
}

async function handle(req, res, { id } = {}) {
  const pool = getPool();
  try {
    // Switch the page on (creates the table) and add the starter list. Both are safe to run again.
    if (req.method === 'POST' && ['setup', 'seed'].includes((req.body || {}).action)) {
      const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
      if (!admin) return;
      if (req.body.action === 'setup') {
        if (admin.role !== 'super_admin') return respondError(res, 403, 'Only a super admin can switch this page on.');
        for (const sql of SETUP_SQL) await pool.query(sql);
        return respondSuccess(res, 200, { ok: true });
      }
      const chapterId = req.body.chapterId;
      if (!chapterId) return respondError(res, 400, 'chapterId is required');
      if (!canActOnChapter(admin, chapterId)) return respondError(res, 403, 'You can only add tools in your own chapter');
      let added = 0;
      for (const t of STARTER) {
        const r = await pool.query(
          `INSERT INTO tools (chapter_id, name, category, price, summary, price_note, student_deal, link, status)
           SELECT $1::uuid, $2::varchar, $3::varchar, $4::varchar, $5::varchar, $6::varchar, $7::boolean, $8::text, 'published'
            WHERE NOT EXISTS (SELECT 1 FROM tools WHERE chapter_id = $1::uuid AND lower(name) = lower($2::varchar))`,
          [chapterId, t.name, t.category, t.price, t.summary, t.priceNote, t.studentDeal === true, t.link]);
        added += r.rowCount;
      }
      return respondSuccess(res, 200, { ok: true, added, total: STARTER.length });
    }

    if (req.method === 'GET' && req.query.all) {
      const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
      if (!admin) return;
      if (!canActOnChapter(admin, req.query.chapterId)) return respondError(res, 403, 'You can only view tools in your own chapter');
      const st = STATUSES.includes(req.query.status) ? req.query.status : null;
      const r = await pool.query(
        `SELECT t.${COLUMNS.split(', ').join(', t.')}, u.first_name AS by_first, u.last_name AS by_last
           FROM tools t LEFT JOIN users u ON u.id = t.suggested_by
          WHERE t.chapter_id = $1 ${st ? 'AND t.status = $2' : ''} ORDER BY (t.status = 'pending') DESC, CASE WHEN t.status = 'pending' THEN t.created_at END DESC, lower(t.name) LIMIT 500`, st ? [req.query.chapterId, st] : [req.query.chapterId]);
      return respondSuccess(res, 200, { data: r.rows, setup: true });
    }

    if (req.method === 'GET') {
      const user = requireAuth(req, res);
      if (!user) return;
      if (!user.chapterId) return respondSuccess(res, 200, { data: [] });
      const r = await pool.query(`SELECT ${COLUMNS.replace(', suggested_by', '')} FROM tools WHERE chapter_id = $1 AND status = 'published' ORDER BY lower(name)`, [user.chapterId]);
      return respondSuccess(res, 200, { data: r.rows });
    }

    if (req.method === 'POST' && (req.body || {}).action === 'suggest') {
      const user = requireAuth(req, res);
      if (!user) return;
      if (!user.chapterId) return respondError(res, 400, 'Your account is not linked to a chapter yet.');
      const { fields, error } = clean(req.body, false);
      if (error) return respondError(res, 400, error);
      const recent = Number((await pool.query(`SELECT COUNT(*)::int AS n FROM tools WHERE suggested_by = $1 AND created_at > NOW() - INTERVAL '1 day'`, [user.id])).rows[0].n);
      if (recent >= SUGGESTIONS_PER_DAY) return respondError(res, 429, `You can suggest up to ${SUGGESTIONS_PER_DAY} tools a day. Please try again tomorrow.`);
      const toolId = uuidv4();
      await pool.query(
        `INSERT INTO tools (id, chapter_id, name, category, price, summary, price_note, student_deal, link, status, suggested_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'pending',$10)`,
        [toolId, user.chapterId, fields.name, fields.category, fields.price, fields.summary, fields.price_note, fields.student_deal, fields.link, user.id]);
      return respondSuccess(res, 201, { id: toolId, status: 'pending' });
    }

    if (req.method === 'POST') {
      const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
      if (!admin) return;
      const chapterId = (req.body || {}).chapterId;
      if (!chapterId) return respondError(res, 400, 'chapterId is required');
      if (!canActOnChapter(admin, chapterId)) return respondError(res, 403, 'You can only add tools in your own chapter');
      const { fields, error } = clean(req.body, false);
      if (error) return respondError(res, 400, error);
      const toolId = uuidv4();
      await pool.query(
        `INSERT INTO tools (id, chapter_id, name, category, price, summary, price_note, student_deal, link, status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'published')`,
        [toolId, chapterId, fields.name, fields.category, fields.price, fields.summary, fields.price_note, fields.student_deal, fields.link]);
      await postUpdate(pool, { type: 'tool', refId: toolId, chapterId, authorId: admin.id, data: { name: fields.name, summary: fields.summary, studentDeal: fields.student_deal } });
      return respondSuccess(res, 201, { id: toolId });
    }

    if ((req.method === 'PATCH' || req.method === 'DELETE') && id) {
      const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
      if (!admin) return;
      const found = await pool.query('SELECT chapter_id, status FROM tools WHERE id = $1', [id]);
      if (!found.rows[0]) return respondError(res, 404, 'Tool not found');
      if (!canActOnChapter(admin, found.rows[0].chapter_id)) return respondError(res, 403, 'You can only manage tools in your own chapter');
      if (req.method === 'DELETE') { await pool.query('DELETE FROM tools WHERE id = $1', [id]); return respondSuccess(res, 200, { ok: true }); }
      const body = req.body || {};
      const { fields, error } = clean(body, true);
      if (error) return respondError(res, 400, error);
      if ('status' in body) { if (!STATUSES.includes(body.status)) return respondError(res, 400, 'Invalid status'); fields.status = body.status; }
      const keys = Object.keys(fields);
      if (!keys.length) return respondError(res, 400, 'Nothing to update');
      await pool.query(`UPDATE tools SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = $1`, [id, ...keys.map(k => fields[k])]);
      // Approving a member's suggestion announces it. Showing a hidden tool again, or editing one, does not.
      if (fields.status === 'published' && found.rows[0].status === 'pending') {
        const t = (await pool.query('SELECT name, summary, student_deal FROM tools WHERE id = $1', [id])).rows[0];
        await postUpdate(pool, { type: 'tool', refId: id, chapterId: found.rows[0].chapter_id, authorId: admin.id, data: { name: t.name, summary: t.summary, studentDeal: t.student_deal } });
      }
      return respondSuccess(res, 200, { ok: true });
    }

    return respondError(res, 404, 'Not found');
  } catch (e) {
    if (isMissingTable(e)) {
      if (req.method === 'GET' && req.query.all) return respondSuccess(res, 200, { data: [], setup: false });
      if (req.method === 'GET') return respondSuccess(res, 200, { data: [] });
      return respondError(res, 503, 'Build tools are not switched on yet. Please check back soon.');
    }
    throw e;
  }
}

module.exports = { handle };
