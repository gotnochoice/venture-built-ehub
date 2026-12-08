const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, canActOnChapter } = require('./access');
const { randomUUID: uuidv4 } = require('crypto');
const { postUpdate } = require('./updates');

// Co-founder board for Cohort and Club members (needs database/migrations/cofounders_v1.sql).
// GET    /api/v1/cofounders                      - open posts in my chapter (mine include who is interested)
// POST   /api/v1/cofounders {headline, idea, stage, lookingFor[], iBring, commitment}   - post
// POST   /api/v1/cofounders {action:'interest', id, message}      - raise a hand (again = update the note)
// POST   /api/v1/cofounders {action:'withdraw', id}               - take the hand back
// PATCH  /api/v1/cofounders/:id {status:'open'|'filled'|'closed'} - owner or admin
// DELETE /api/v1/cofounders/:id                                   - owner or admin

const STAGES = ['idea', 'building', 'launched'];
const ROLES = ['technical', 'sales', 'design', 'product', 'operations', 'marketing', 'finance', 'other'];
const COMMITS = ['side', 'part_time', 'full_time'];
const STATUSES = ['open', 'filled', 'closed'];
const OPEN_POSTS_PER_PERSON = 3;
const TIER = ['club_member', 'cohort_member', 'chapter_admin', 'super_admin'];
const ADMINS = ['chapter_admin', 'super_admin'];
const isMissingTable = (e) => e && e.code === '42P01';

async function dbRole(pool, id) {
  const r = await pool.query('SELECT role, chapter_id, first_name FROM users WHERE id = $1', [id]);
  return r.rows[0] || null;
}

async function handle(req, res, { id } = {}) {
  const pool = getPool();
  try {
    const user = requireAuth(req, res);
    if (!user) return;
    const me = await dbRole(pool, user.id);
    if (!me || !TIER.includes(me.role)) return respondError(res, 403, 'The co-founder board is for Cohort and Club members.');
    const chapterId = me.chapter_id;
    const isAdmin = ADMINS.includes(me.role);
    if (!chapterId) return respondSuccess(res, 200, { data: [] });

    if (req.method === 'GET') {
      const posts = (await pool.query(
        `SELECT p.id, p.user_id, p.headline, p.idea, p.stage, p.looking_for, p.i_bring, p.commitment, p.status, p.created_at,
                u.first_name, u.last_name, u.role AS poster_role,
                (SELECT COUNT(*)::int FROM cofounder_interests i WHERE i.post_id = p.id) AS interest_count,
                EXISTS (SELECT 1 FROM cofounder_interests i WHERE i.post_id = p.id AND i.user_id = $2) AS i_am_interested
           FROM cofounder_posts p JOIN users u ON u.id = p.user_id
          WHERE p.chapter_id = $1 AND (p.status = 'open' OR p.user_id = $2 OR $3::boolean)
          ORDER BY (p.status = 'open') DESC, p.created_at DESC LIMIT 200`, [chapterId, user.id, isAdmin])).rows;
      const mineIds = posts.filter(p => p.user_id === user.id || isAdmin).map(p => p.id);
      let interests = [];
      if (mineIds.length) interests = (await pool.query(
        `SELECT i.post_id, i.user_id, i.message, i.created_at, u.first_name, u.last_name, u.role
           FROM cofounder_interests i JOIN users u ON u.id = i.user_id WHERE i.post_id = ANY($1::uuid[]) ORDER BY i.created_at`, [mineIds])).rows;
      return respondSuccess(res, 200, { data: posts.map(p => ({
        ...p, mine: p.user_id === user.id,
        interested: (p.user_id === user.id || isAdmin) ? interests.filter(i => i.post_id === p.id) : undefined,
      })) });
    }

    if (req.method === 'POST' && (req.body || {}).action === 'interest') {
      const post = (await pool.query('SELECT id, user_id, chapter_id, status FROM cofounder_posts WHERE id = $1', [req.body.id])).rows[0];
      if (!post || post.chapter_id !== chapterId) return respondError(res, 404, 'Post not found');
      if (post.user_id === user.id) return respondError(res, 400, 'This is your own post.');
      if (post.status !== 'open') return respondError(res, 400, 'This one is no longer open.');
      const message = String(req.body.message || '').trim().slice(0, 500) || null;
      await pool.query(
        `INSERT INTO cofounder_interests (post_id, user_id, message) VALUES ($1,$2,$3)
         ON CONFLICT (post_id, user_id) DO UPDATE SET message = EXCLUDED.message`, [post.id, user.id, message]);
      return respondSuccess(res, 200, { ok: true });
    }
    if (req.method === 'POST' && (req.body || {}).action === 'withdraw') {
      await pool.query('DELETE FROM cofounder_interests WHERE post_id = $1 AND user_id = $2', [req.body.id, user.id]);
      return respondSuccess(res, 200, { ok: true });
    }

    if (req.method === 'POST') {
      const b = req.body || {};
      const headline = String(b.headline || '').trim().slice(0, 140), idea = String(b.idea || '').trim().slice(0, 2000);
      if (headline.length < 6) return respondError(res, 400, 'Give your post a short headline, like "Building a delivery app for farmers".');
      if (idea.length < 20) return respondError(res, 400, 'Tell people a little more about the idea (a couple of lines).');
      const stage = STAGES.includes(b.stage) ? b.stage : 'idea';
      const commitment = COMMITS.includes(b.commitment) ? b.commitment : 'part_time';
      const lookingFor = [...new Set((Array.isArray(b.lookingFor) ? b.lookingFor : []).filter(r => ROLES.includes(r)))];
      if (!lookingFor.length) return respondError(res, 400, 'Pick at least one kind of co-founder you are looking for.');
      const open = Number((await pool.query(`SELECT COUNT(*)::int AS n FROM cofounder_posts WHERE user_id = $1 AND status = 'open'`, [user.id])).rows[0].n);
      if (open >= OPEN_POSTS_PER_PERSON) return respondError(res, 429, `You can have ${OPEN_POSTS_PER_PERSON} open posts at a time. Close one first.`);
      const postId = uuidv4();
      await pool.query(
        `INSERT INTO cofounder_posts (id, chapter_id, user_id, headline, idea, stage, looking_for, i_bring, commitment) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [postId, chapterId, user.id, headline, idea, stage, lookingFor, String(b.iBring || '').trim().slice(0, 240) || null, commitment]);
      await postUpdate(pool, { type: 'cofounder', refId: postId, chapterId, audience: 'cohort', authorId: user.id,
        data: { headline, name: me.first_name || '', lookingFor, stage } });
      return respondSuccess(res, 201, { id: postId });
    }

    if ((req.method === 'PATCH' || req.method === 'DELETE') && id) {
      const post = (await pool.query('SELECT id, user_id, chapter_id FROM cofounder_posts WHERE id = $1', [id])).rows[0];
      if (!post) return respondError(res, 404, 'Post not found');
      const owns = post.user_id === user.id;
      if (!owns && !(isAdmin && canActOnChapter({ ...user, role: me.role }, post.chapter_id))) return respondError(res, 403, 'Only the person who posted it can change it.');
      if (req.method === 'DELETE') { await pool.query('DELETE FROM cofounder_posts WHERE id = $1', [id]); return respondSuccess(res, 200, { ok: true }); }
      const status = (req.body || {}).status;
      if (!STATUSES.includes(status)) return respondError(res, 400, 'Invalid status');
      await pool.query('UPDATE cofounder_posts SET status = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1', [id, status]);
      return respondSuccess(res, 200, { ok: true });
    }

    return respondError(res, 404, 'Not found');
  } catch (e) {
    if (isMissingTable(e)) {
      if (req.method === 'GET') return respondSuccess(res, 200, { data: [], setup: false });
      return respondError(res, 503, 'The co-founder board is not switched on yet. Please check back soon.');
    }
    throw e;
  }
}

module.exports = { handle };
