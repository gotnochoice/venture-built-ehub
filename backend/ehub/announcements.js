const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { emailConfigured } = require('../email');
const { hasColumns } = require('./schemaCheck');
const U = require('./updates');
const { randomUUID: uuidv4 } = require('crypto');   // Node's built-in

const COHORT_TIER_ROLES = ['club_member', 'cohort_member', 'chapter_admin', 'super_admin'];

// GET  /api/v1/announcements                      - member: visible announcements in my chapter (incl. automatic "what's new" ones), with my answer
// GET  /api/v1/announcements?chapterId=...&all=1  - admin: every announcement in a chapter, with email and answer counts
// GET  /api/v1/announcements?answers=<id>         - admin: who answered what (for sizes, counts, CSV)
// GET  /api/v1/announcements?settings=1           - admin: which automatic updates are on
// POST /api/v1/announcements {chapterId,title,body,audience,question?,options?,email?}  - admin: post one
// POST /api/v1/announcements {action:'answer', id, choice}        - member: answer the question
// POST /api/v1/announcements {action:'email-more', id}            - admin: email the next batch who have not had it
// POST /api/v1/announcements {action:'update-settings', settings} - admin: switch automatic updates on or off

function cleanOptions(raw) {
  const list = (Array.isArray(raw) ? raw : []).map(x => String(x == null ? '' : x).trim().slice(0, 30)).filter(Boolean);
  return [...new Set(list)].slice(0, 8);
}

async function loadAnnouncement(pool, id) {
  if (!/^[0-9a-f-]{36}$/i.test(String(id || ''))) return null;
  const v3 = await U.v3Ready(pool);
  const r = await pool.query(`SELECT id, chapter_id, title, body, audience, created_at, question, options ${v3 ? ', kind, link, cohort_id' : ''} FROM announcements WHERE id = $1`, [id]);
  return r.rows[0] || null;
}

async function handle(req, res) {
  const pool = getPool();

  // Admin: which automatic updates are on.
  if (req.method === 'GET' && req.query.settings) {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;
    return respondSuccess(res, 200, { data: { settings: await U.getConfig(pool), ready: await U.v3Ready(pool), emailReady: emailConfigured(), dailyCap: U.dailyCap() } });
  }

  // Admin: who answered what.
  if (req.method === 'GET' && req.query.answers) {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;
    if (!(await U.v2Ready(pool))) return respondError(res, 409, 'Run database/migrations/announce_v2.sql in Supabase first.');
    const a = await loadAnnouncement(pool, req.query.answers);
    if (!a) return respondError(res, 404, 'Announcement not found');
    if (!canActOnChapter(admin, a.chapter_id)) return respondError(res, 403, 'You can only view announcements in your own chapter');
    const answers = (await pool.query(
      `SELECT u.id, u.first_name, u.last_name, u.email, u.role, x.choice, x.answered_at
         FROM announcement_answers x JOIN users u ON u.id = x.user_id WHERE x.announcement_id = $1 ORDER BY u.first_name, u.last_name`, [a.id])).rows;
    // Everyone who can see it and has not answered yet (email preferences do not matter here: they still see it in the hub).
    const roles = a.audience === 'cohort' ? (a.cohort_id ? ['club_member', 'cohort_member'] : ['cohort_member']) : ['member', 'community_member', 'club_member', 'cohort_member'];
    const pParams = [a.chapter_id, roles, a.id];
    let pWhere = `u.chapter_id = $1 AND u.role = ANY($2::text[]) AND NOT EXISTS (SELECT 1 FROM announcement_answers x WHERE x.announcement_id = $3 AND x.user_id = u.id)`;
    if (await hasColumns(pool, 'users', ['suspended_at'])) pWhere += ' AND u.suspended_at IS NULL';
    if (a.cohort_id) { pParams.push(a.cohort_id); pWhere += ` AND EXISTS (SELECT 1 FROM memberships m WHERE m.cohort_id = $${pParams.length}::uuid AND m.user_id = u.id AND m.status IN ('admitted','graduated'))`; }
    const pending = (await pool.query(`SELECT u.id, u.first_name, u.last_name, u.email, u.role FROM users u WHERE ${pWhere} ORDER BY u.first_name, u.last_name`, pParams)).rows;
    const audience = answers.length + pending.length;
    const counts = {};
    (a.options || []).forEach(o => { counts[o] = 0; });
    answers.forEach(x => { counts[x.choice] = (counts[x.choice] || 0) + 1; });
    return respondSuccess(res, 200, { data: { question: a.question, options: a.options || [], counts, answers, pending, audience, answered: answers.length } });
  }

  // Admin: every announcement in a chapter.
  if (req.method === 'GET' && req.query.all) {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;
    if (!canActOnChapter(admin, req.query.chapterId)) {
      return respondError(res, 403, 'You can only view announcements in your own chapter');
    }
    const ready = await U.v2Ready(pool), v3 = await U.v3Ready(pool), pop = await hasColumns(pool, 'announcements', ['popup', 'popup_required']);
    const result = await pool.query(
      `SELECT a.id, a.chapter_id, a.title, a.body, a.audience, a.created_at, u.first_name, u.last_name
              ${ready ? ', a.question, a.options, a.email_requested' : ''} ${v3 ? ', a.kind, a.link, a.cohort_id' : ''} ${pop ? ', a.popup, a.popup_required' : ''}
       FROM announcements a JOIN users u ON u.id = a.author_id
       WHERE a.chapter_id = $1 ORDER BY a.created_at DESC`,
      [req.query.chapterId]
    );
    if (ready) {
      for (const row of result.rows) {
        if (row.email_requested) row.email = await U.emailProgress(pool, row);
        if (row.question) row.answered = Number((await pool.query('SELECT COUNT(*)::int AS n FROM announcement_answers WHERE announcement_id = $1', [row.id])).rows[0].n);
      }
    }
    return respondSuccess(res, 200, { data: result.rows, setup: ready });
  }

  // Member: the announcements I can see, and what I answered.
  if (req.method === 'GET') {
    const user = requireAuth(req, res);
    if (!user) return;
    if (!user.chapterId) return respondSuccess(res, 200, { data: [] });

    // 'Cohort members only' posts are for the Cohort. A Club member only sees a cohort-audience post that is aimed at their own cohort.
    const ready = await U.v2Ready(pool), v3 = await U.v3Ready(pool), pop = await hasColumns(pool, 'announcements', ['popup', 'popup_required']);
    const isAdmin = ['super_admin', 'chapter_admin'].includes(user.role);
    const audiences = COHORT_TIER_ROLES.includes(user.role) && (user.role !== 'club_member' || v3) ? ['all', 'cohort'] : ['all'];
    const result = await pool.query(
      `SELECT a.id, a.title, a.body, a.audience, a.created_at, u.first_name, u.last_name
              ${ready ? ", a.question, a.options, (SELECT x.choice FROM announcement_answers x WHERE x.announcement_id = a.id AND x.user_id = $3) AS my_choice" : ''}
              ${v3 ? ', a.kind, a.link' : ''} ${pop ? ', a.popup, a.popup_required' : ''}
       FROM announcements a JOIN users u ON u.id = a.author_id
       WHERE a.chapter_id = $1 AND a.audience = ANY($2)
         ${v3 && user.role === 'club_member' ? "AND (a.audience <> 'cohort' OR a.cohort_id IS NOT NULL)" : ''}
         ${v3 && !isAdmin ? `AND (a.cohort_id IS NULL OR EXISTS (SELECT 1 FROM memberships m WHERE m.cohort_id = a.cohort_id AND m.user_id = ${ready ? '$3' : '$3'} AND m.status IN ('admitted','graduated')))` : ''}
       ORDER BY a.created_at DESC`,
      ready || (v3 && !isAdmin) ? [user.chapterId, audiences, user.id] : [user.chapterId, audiences]
    );
    return respondSuccess(res, 200, { data: result.rows });
  }

  if (req.method === 'POST') {
    const body = req.body || {};

    // Member answers a question.
    if (body.action === 'answer') {
      const user = requireAuth(req, res);
      if (!user) return;
      if (!(await U.v2Ready(pool))) return respondError(res, 409, 'Answers are not switched on yet. Please try again later.');
      const a = await loadAnnouncement(pool, body.id);
      let visible = a && a.chapter_id === user.chapterId && (a.audience === 'all' || (COHORT_TIER_ROLES.includes(user.role) && !(user.role === 'club_member' && !a.cohort_id)));
      if (visible && a.cohort_id && !['super_admin', 'chapter_admin'].includes(user.role)) {
        visible = !!(await pool.query(`SELECT 1 FROM memberships WHERE cohort_id = $1 AND user_id = $2 AND status IN ('admitted','graduated') LIMIT 1`, [a.cohort_id, user.id])).rows[0];
      }
      if (!visible || !a.question) return respondError(res, 404, 'Question not found');
      const choice = String(body.choice || '');
      if (!(a.options || []).includes(choice)) return respondError(res, 400, 'Please pick one of the choices.');
      await pool.query(
        `INSERT INTO announcement_answers (announcement_id, user_id, choice) VALUES ($1, $2, $3)
         ON CONFLICT (announcement_id, user_id) DO UPDATE SET choice = EXCLUDED.choice, answered_at = CURRENT_TIMESTAMP`, [a.id, user.id, choice]);
      return respondSuccess(res, 200, { ok: true, choice });
    }

    // Admin: switch automatic updates on or off.
    if (body.action === 'update-settings') {
      const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
      if (!admin) return;
      try { return respondSuccess(res, 200, { data: await U.setConfig(pool, body.settings || {}, admin.id) }); }
      catch (e) { return respondError(res, 503, 'Settings are not switched on yet. Run the setup check on the admin Home first.'); }
    }

    // Admin: fix the wording of a posted announcement (title, text, and the question's wording; the choices stay so answers still line up).
    if (body.action === 'edit') {
      const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
      if (!admin) return;
      const a = await loadAnnouncement(pool, body.id);
      if (!a) return respondError(res, 404, 'Announcement not found');
      if (!canActOnChapter(admin, a.chapter_id)) return respondError(res, 403, 'You can only manage announcements in your own chapter');
      const title = String(body.title || '').trim().slice(0, 200), text = String(body.body || '').trim();
      if (!title || !text) return respondError(res, 400, 'Title and message are required');
      const q = a.question ? String(body.question || a.question).trim().slice(0, 200) : null;
      await pool.query('UPDATE announcements SET title = $2, body = $3' + (a.question ? ', question = $4' : '') + ' WHERE id = $1', a.question ? [a.id, title, text, q] : [a.id, title, text]);
      return respondSuccess(res, 200, { updated: true });
    }

    // Admin: delete an announcement (and its answers). Members stop seeing it straight away; emails already sent stay sent.
    if (body.action === 'delete') {
      const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
      if (!admin) return;
      const a = await loadAnnouncement(pool, body.id);
      if (!a) return respondError(res, 404, 'Announcement not found');
      if (!canActOnChapter(admin, a.chapter_id)) return respondError(res, 403, 'You can only manage announcements in your own chapter');
      await pool.query('DELETE FROM announcements WHERE id = $1', [a.id]);
      return respondSuccess(res, 200, { deleted: true });
    }

    // Admin: turn the pop-up (and must-answer) on or off for an announcement that is already posted.
    if (body.action === 'set-popup') {
      const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
      if (!admin) return;
      if (!(await hasColumns(pool, 'announcements', ['popup', 'popup_required']))) return respondError(res, 409, 'Run the setup check on the admin Home and click Fix it for me first.');
      const a = await loadAnnouncement(pool, body.id);
      if (!a) return respondError(res, 404, 'Announcement not found');
      if (!canActOnChapter(admin, a.chapter_id)) return respondError(res, 403, 'You can only manage announcements in your own chapter');
      if (!a.question) return respondError(res, 400, 'Only announcements with a question can pop up');
      const popup = body.popup === true, required = popup && body.popupRequired === true;
      await pool.query('UPDATE announcements SET popup = $2, popup_required = $3 WHERE id = $1', [a.id, popup, required]);
      return respondSuccess(res, 200, { popup, popup_required: required });
    }

    // Admin: email the next batch.
    if (body.action === 'email-more') {
      const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
      if (!admin) return;
      if (!(await U.v2Ready(pool))) return respondError(res, 409, 'Run database/migrations/announce_v2.sql in Supabase first.');
      const a = await loadAnnouncement(pool, body.id);
      if (!a) return respondError(res, 404, 'Announcement not found');
      if (!canActOnChapter(admin, a.chapter_id)) return respondError(res, 403, 'You can only manage announcements in your own chapter');
      return respondSuccess(res, 200, await U.sendBatch(pool, a));
    }

    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;

    const { chapterId, title, audience } = body;
    const text = body.body;
    if (!chapterId || !title || !text) return respondError(res, 400, 'chapterId, title, and body are required');
    if (audience && !['all', 'cohort'].includes(audience)) {
      return respondError(res, 400, "audience must be 'all' or 'cohort'");
    }
    if (!canActOnChapter(admin, chapterId)) {
      return respondError(res, 403, 'You can only post announcements in your own chapter');
    }

    const ready = await U.v2Ready(pool), v3 = await U.v3Ready(pool), pop = await hasColumns(pool, 'announcements', ['popup', 'popup_required']);
    const question = String(body.question || '').trim().slice(0, 200);
    const options = cleanOptions(body.options);
    if (question && options.length < 2) return respondError(res, 400, 'Add at least two choices for your question.');
    const wantsEmail = body.email !== false;
    const wantsPopup = body.popup === true && !!question, popupRequired = wantsPopup && body.popupRequired === true;   // a pop-up needs a question to answer
    if (wantsPopup && !pop) return respondError(res, 409, 'To show it as a pop-up, run the setup check on the admin Home and click Fix it for me first.');
    if (question && !ready) {
      return respondError(res, 409, 'To ask a question, run database/migrations/announce_v2.sql in Supabase first (Setup check says how).');
    }

    const announcementId = uuidv4();
    if (ready) {
      await pool.query(
        `INSERT INTO announcements (id, chapter_id, author_id, title, body, audience, question, options, email_requested${v3 ? ', kind' : ''}${pop ? ', popup, popup_required' : ''})
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9${v3 ? ", 'announcement'" : ''}${pop ? ', $10, $11' : ''})`,
        [announcementId, chapterId, admin.id, title, text, audience || 'all', question || null, question ? JSON.stringify(options) : null, wantsEmail, ...(pop ? [wantsPopup, popupRequired] : [])]);
    } else {
      await pool.query(
        `INSERT INTO announcements (id, chapter_id, author_id, title, body, audience) VALUES ($1, $2, $3, $4, $5, $6)`,
        [announcementId, chapterId, admin.id, title, text, audience || 'all']);
    }
    let email = null;
    if (ready && wantsEmail) {
      email = await U.sendBatch(pool, { id: announcementId, chapter_id: chapterId, title, body: text, audience: audience || 'all', cohort_id: null, kind: 'announcement', link: null, question: question || null, options: question ? options : null });
    }
    if (!ready && wantsEmail) email = { ok: false, reason: 'Posted in the hub, but not emailed: run database/migrations/announce_v2.sql in Supabase first (Setup check says how).' };
    try {
      await require('../push').notifyAudience(pool, { chapterId, audience: audience || 'all', exclude: admin.id }, { title, body: text, url: '/announcements', tag: `ann-${announcementId}`, category: 'announcements' });
    } catch (e) { /* alerts never block a post */ }
    return respondSuccess(res, 201, { id: announcementId, email });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
