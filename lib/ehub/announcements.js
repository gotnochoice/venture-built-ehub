const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { hasColumns } = require('./schemaCheck');
const { sendEmail, emailConfigured, layout, esc, SITE_URL } = require('../email');
const { randomUUID: uuidv4 } = require('crypto');   // Node's built-in

const COHORT_TIER_ROLES = ['club_member', 'cohort_member', 'chapter_admin', 'super_admin'];
const MEMBER_ROLES = ['member', 'community_member', 'club_member', 'cohort_member'];
const EMAIL_BATCH = 40;   // per click / per post, so one request stays quick and inside the free email limit

// GET  /api/v1/announcements                      - member: visible announcements in my chapter, with my answer
// GET  /api/v1/announcements?chapterId=..&all=1    - admin: every announcement in a chapter (with answer and email counts)
// GET  /api/v1/announcements?answers=<id>          - admin: who answered what (for sizes, counts, CSV)
// POST /api/v1/announcements {chapterId,title,body,audience,question?,options?,email?}  - admin: post one
// POST /api/v1/announcements {action:'answer', id, choice}   - member: answer the question
// POST /api/v1/announcements {action:'email-more', id}       - admin: email the next batch who have not had it

async function v2Ready(pool) {
  return (await hasColumns(pool, 'announcements', ['question', 'options', 'email_requested']))
    && (await hasColumns(pool, 'announcement_answers', ['announcement_id', 'user_id', 'choice']))
    && (await hasColumns(pool, 'announcement_emails', ['announcement_id', 'user_id']));
}

function cleanOptions(raw) {
  const list = (Array.isArray(raw) ? raw : []).map(x => String(x == null ? '' : x).trim().slice(0, 30)).filter(Boolean);
  return [...new Set(list)].slice(0, 8);
}

// People who should get this announcement by email: right audience, confirmed address, not suspended,
// and have not switched announcement notices off.
async function recipientsSql(pool, audienceOnlyCohort) {
  const roles = audienceOnlyCohort ? ['club_member', 'cohort_member'] : MEMBER_ROLES;
  const canSuspend = await hasColumns(pool, 'users', ['suspended_at']);
  const verified = await hasColumns(pool, 'users', ['email_verified_at']);
  const prefs = await hasColumns(pool, 'notification_prefs', ['user_id', 'prefs']);
  const where = [
    'u.chapter_id = $1', 'u.role = ANY($2::text[])', "u.email IS NOT NULL", "u.email <> ''",
    canSuspend ? 'u.suspended_at IS NULL' : null,
    verified ? 'u.email_verified_at IS NOT NULL' : null,
    prefs ? "NOT EXISTS (SELECT 1 FROM notification_prefs np WHERE np.user_id = u.id AND np.prefs->>'announcements' = 'false')" : null,
  ].filter(Boolean).join(' AND ');
  return { roles, where };
}

async function emailProgress(pool, a) {
  const { roles, where } = await recipientsSql(pool, a.audience === 'cohort');
  const total = Number((await pool.query(`SELECT COUNT(*)::int AS n FROM users u WHERE ${where}`, [a.chapter_id, roles])).rows[0].n);
  const sent = Number((await pool.query('SELECT COUNT(*)::int AS n FROM announcement_emails WHERE announcement_id = $1', [a.id])).rows[0].n);
  return { total, sent, remaining: Math.max(0, total - Math.min(total, sent)) };
}

function mailFor(a, user) {
  const hasQ = a.question && Array.isArray(a.options) && a.options.length;
  const optionsHtml = hasQ
    ? `<p style="margin:16px 0 4px;"><b>${esc(a.question)}</b></p><p style="margin:0 0 4px;">${a.options.map(o => `<span style="display:inline-block;border:1px solid #cfd6cf;border-radius:999px;padding:5px 12px;margin:0 6px 6px 0;font-size:14px;">${esc(o)}</span>`).join('')}</p>`
    : '';
  const html = layout({
    heading: a.title,
    bodyHtml: `<p style="white-space:pre-wrap;margin:0;">${esc(a.body)}</p>${optionsHtml}`,
    buttonText: hasQ ? 'Answer in the hub' : 'Open the hub',
    buttonUrl: `${SITE_URL()}/announcements`,
    footer: 'You get this because you are a member of Venture Built. To stop announcement emails, turn off "Announcements" in Notifications inside the hub.',
  });
  const text = `${a.title}\n\n${a.body}\n${hasQ ? `\n${a.question}\nOptions: ${a.options.join(', ')}\nAnswer here: ${SITE_URL()}/announcements\n` : `\n${SITE_URL()}/announcements\n`}\nTo stop these emails, turn off "Announcements" in Notifications inside the hub.`;
  return { subject: a.title, html, text };
}

// Emails the next batch of people who have not had this announcement yet. Safe to call again.
async function sendBatch(pool, a, limit = EMAIL_BATCH) {
  if (!emailConfigured()) return { ok: false, reason: 'Email is not set up yet (see docs/EMAIL_SETUP.md), so it was only posted in the hub.' };
  const { roles, where } = await recipientsSql(pool, a.audience === 'cohort');
  const rows = (await pool.query(
    `SELECT u.id, u.email, u.first_name FROM users u
      WHERE ${where} AND NOT EXISTS (SELECT 1 FROM announcement_emails ae WHERE ae.announcement_id = $3 AND ae.user_id = u.id)
      ORDER BY u.created_at LIMIT ${Math.max(1, Math.min(EMAIL_BATCH, limit))}`, [a.chapter_id, roles, a.id])).rows;
  let sent = 0, failed = 0;
  for (const u of rows) {
    const claim = await pool.query('INSERT INTO announcement_emails (announcement_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING user_id', [a.id, u.id]);
    if (!claim.rows[0]) continue;
    const r = await sendEmail({ to: u.email, ...mailFor(a, u) });
    if (r.ok) sent++;
    else { failed++; await pool.query('DELETE FROM announcement_emails WHERE announcement_id = $1 AND user_id = $2', [a.id, u.id]); if (r.reason === 'provider_error' && r.status === 429) break; }
  }
  return { ok: true, sent, failed, ...(await emailProgress(pool, a)) };
}

async function loadAnnouncement(pool, id) {
  const r = await pool.query('SELECT id, chapter_id, title, body, audience, question, options FROM announcements WHERE id = $1', [id]);
  return r.rows[0] || null;
}

async function handle(req, res) {
  const pool = getPool();

  // Admin: who answered what.
  if (req.method === 'GET' && req.query.answers) {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;
    if (!(await v2Ready(pool))) return respondError(res, 409, 'Run backend/announce_v2.sql in Supabase first.');
    const a = await loadAnnouncement(pool, req.query.answers);
    if (!a) return respondError(res, 404, 'Announcement not found');
    if (!canActOnChapter(admin, a.chapter_id)) return respondError(res, 403, 'You can only view announcements in your own chapter');
    const answers = (await pool.query(
      `SELECT u.id, u.first_name, u.last_name, u.email, u.role, x.choice, x.answered_at
         FROM announcement_answers x JOIN users u ON u.id = x.user_id WHERE x.announcement_id = $1 ORDER BY u.first_name, u.last_name`, [a.id])).rows;
    const { roles, where } = await recipientsSql(pool, a.audience === 'cohort');
    const audience = Number((await pool.query(`SELECT COUNT(*)::int AS n FROM users u WHERE u.chapter_id = $1 AND u.role = ANY($2::text[])`, [a.chapter_id, roles])).rows[0].n);
    const counts = {};
    (a.options || []).forEach(o => { counts[o] = 0; });
    answers.forEach(x => { counts[x.choice] = (counts[x.choice] || 0) + 1; });
    return respondSuccess(res, 200, { data: { question: a.question, options: a.options || [], counts, answers, audience, answered: answers.length } });
  }

  // Admin: every announcement in a chapter.
  if (req.method === 'GET' && req.query.all) {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
    if (!admin) return;
    if (!canActOnChapter(admin, req.query.chapterId)) {
      return respondError(res, 403, 'You can only view announcements in your own chapter');
    }
    const ready = await v2Ready(pool);
    const result = await pool.query(
      `SELECT a.id, a.chapter_id, a.title, a.body, a.audience, a.created_at, u.first_name, u.last_name
              ${ready ? ', a.question, a.options, a.email_requested' : ''}
       FROM announcements a JOIN users u ON u.id = a.author_id
       WHERE a.chapter_id = $1 ORDER BY a.created_at DESC`,
      [req.query.chapterId]
    );
    if (ready) {
      for (const row of result.rows) {
        if (row.email_requested) row.email = await emailProgress(pool, row);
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

    const audiences = COHORT_TIER_ROLES.includes(user.role) ? ['all', 'cohort'] : ['all'];
    const ready = await v2Ready(pool);
    const result = await pool.query(
      `SELECT a.id, a.title, a.body, a.audience, a.created_at, u.first_name, u.last_name
              ${ready ? ", a.question, a.options, (SELECT x.choice FROM announcement_answers x WHERE x.announcement_id = a.id AND x.user_id = $3) AS my_choice" : ''}
       FROM announcements a JOIN users u ON u.id = a.author_id
       WHERE a.chapter_id = $1 AND a.audience = ANY($2)
       ORDER BY a.created_at DESC`,
      ready ? [user.chapterId, audiences, user.id] : [user.chapterId, audiences]
    );
    return respondSuccess(res, 200, { data: result.rows });
  }

  if (req.method === 'POST') {
    const body = req.body || {};

    // Member answers a question.
    if (body.action === 'answer') {
      const user = requireAuth(req, res);
      if (!user) return;
      if (!(await v2Ready(pool))) return respondError(res, 409, 'Answers are not switched on yet. Please try again later.');
      const a = await loadAnnouncement(pool, body.id);
      const visible = a && a.chapter_id === user.chapterId && (a.audience === 'all' || COHORT_TIER_ROLES.includes(user.role));
      if (!visible || !a.question) return respondError(res, 404, 'Question not found');
      const choice = String(body.choice || '');
      if (!(a.options || []).includes(choice)) return respondError(res, 400, 'Please pick one of the choices.');
      await pool.query(
        `INSERT INTO announcement_answers (announcement_id, user_id, choice) VALUES ($1, $2, $3)
         ON CONFLICT (announcement_id, user_id) DO UPDATE SET choice = EXCLUDED.choice, answered_at = CURRENT_TIMESTAMP`, [a.id, user.id, choice]);
      return respondSuccess(res, 200, { ok: true, choice });
    }

    // Admin: email the next batch.
    if (body.action === 'email-more') {
      const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
      if (!admin) return;
      if (!(await v2Ready(pool))) return respondError(res, 409, 'Run backend/announce_v2.sql in Supabase first.');
      const a = await loadAnnouncement(pool, body.id);
      if (!a) return respondError(res, 404, 'Announcement not found');
      if (!canActOnChapter(admin, a.chapter_id)) return respondError(res, 403, 'You can only manage announcements in your own chapter');
      return respondSuccess(res, 200, await sendBatch(pool, a));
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

    const ready = await v2Ready(pool);
    const question = String(body.question || '').trim().slice(0, 200);
    const options = cleanOptions(body.options);
    if (question && options.length < 2) return respondError(res, 400, 'Add at least two choices for your question.');
    const wantsEmail = body.email !== false;
    if (question && !ready) {
      return respondError(res, 409, 'To ask a question, run backend/announce_v2.sql in Supabase first (Setup check says how).');
    }

    const announcementId = uuidv4();
    if (ready) {
      await pool.query(
        `INSERT INTO announcements (id, chapter_id, author_id, title, body, audience, question, options, email_requested)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [announcementId, chapterId, admin.id, title, text, audience || 'all', question || null, question ? JSON.stringify(options) : null, wantsEmail]);
    } else {
      await pool.query(
        `INSERT INTO announcements (id, chapter_id, author_id, title, body, audience) VALUES ($1, $2, $3, $4, $5, $6)`,
        [announcementId, chapterId, admin.id, title, text, audience || 'all']);
    }
    let email = null;
    if (ready && wantsEmail) {
      const a = { id: announcementId, chapter_id: chapterId, title, body: text, audience: audience || 'all', question: question || null, options: question ? options : null };
      email = await sendBatch(pool, a);
    }
    if (!ready && wantsEmail) email = { ok: false, reason: 'Posted in the hub, but not emailed: run backend/announce_v2.sql in Supabase first (Setup check says how).' };
    return respondSuccess(res, 201, { id: announcementId, email });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
