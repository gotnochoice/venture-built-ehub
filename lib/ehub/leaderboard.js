const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');
const { hasColumns } = require('./schemaCheck');
const privacy = require('./privacy');

// GET /api/v1/leaderboard
//
// Rolling 90-day window, effort only - never venture size or outcome.
// Score = Builder Log entries + approved Cohort submissions + sessions
// attended, each in the last 90 days. Every Club and Cohort member is ranked:
// it is part of the programme, not an opt-in. Returns the public top
// 10 plus the caller's own rank/score even when they're outside it, so
// someone can see where they stand without the whole chapter being
// visible to them (see the Member and Admin Plan's "protect a beginner
// from looking last" concern).
//
// Cohort and Club are scored separately, not pooled into one ranking -
// their programs have different goals/curricula, so a Club member's
// effort shouldn't be judged against a Cohort member's and vice versa.
// A community member has no leaderboard at all yet (ranked roles below).
const RANKED_ROLES = ['cohort_member', 'club_member'];

// Ranking is OFF by default (and until backend/settings_v1.sql has run): the board lists everyone in the
// programme in name order, with no positions or points, so nobody feels left behind before sessions start.
// An admin turns ranking on from the Overview page.
async function rankingOn(pool) {
  try { const r = await pool.query(`SELECT value FROM hub_settings WHERE key = 'leaderboard_ranking'`); return !!(r.rows[0] && r.rows[0].value === true); }
  catch (e) { return false; }
}

async function handle(req, res) {
  const pool = getPool();
  const user = requireAuth(req, res);
  if (!user) return;

  // Admin switch for ranking (super admin: it applies to every chapter).
  if (req.method === 'POST' && (req.body || {}).action === 'set-ranking') {
    if (user.role !== 'super_admin') return respondError(res, 403, 'Only a super admin can change this.');
    try {
      await pool.query(
        `INSERT INTO hub_settings (key, value, updated_by) VALUES ('leaderboard_ranking', $1::jsonb, $2)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW(), updated_by = EXCLUDED.updated_by`, [JSON.stringify(req.body.on === true), user.id]);
    } catch (e) {
      if (e && e.code === '42P01') return respondError(res, 503, 'Run backend/settings_v1.sql in Supabase first.');
      throw e;
    }
    return respondSuccess(res, 200, { data: { on: req.body.on === true } });
  }
  if (req.method === 'GET' && req.query && req.query.settings) {
    if (!['super_admin', 'chapter_admin'].includes(user.role)) return respondError(res, 403, 'Admins only.');
    let ready = true;
    try { await pool.query('SELECT 1 FROM hub_settings LIMIT 1'); } catch (e) { ready = false; }
    return respondSuccess(res, 200, { data: { on: await rankingOn(pool), ready } });
  }

  if (req.method !== 'GET') return respondError(res, 404, 'Not found');
  // A mentor looks at one board at a time (?board=club or cohort) and is not ranked on it.
  const asMentor = user.role === 'mentor';
  const boardRole = asMentor ? (req.query && req.query.board === 'club' ? 'club_member' : 'cohort_member') : user.role;
  if (!asMentor && !RANKED_ROLES.includes(user.role)) return respondSuccess(res, 200, { data: { top: [], mine: null } });
  if (!user.chapterId) return respondSuccess(res, 200, { data: { top: [], mine: null } });

  const ranking = await rankingOn(pool);
  const scored = await pool.query(
    `SELECT u.id, u.first_name, u.last_name,
       (SELECT COUNT(*) FROM builder_log_entries b WHERE b.user_id = u.id AND b.created_at >= NOW() - INTERVAL '90 days')
       +
       (SELECT COUNT(*) FROM submissions s WHERE s.submitted_by = u.id AND s.status = 'approved' AND s.created_at >= NOW() - INTERVAL '90 days')
       +
       (SELECT COUNT(*) FROM attendance a WHERE a.user_id = u.id AND a.checked_in_at >= NOW() - INTERVAL '90 days')
       AS score
     FROM users u
     WHERE u.chapter_id = $1 AND u.role = $2 ${(await hasColumns(pool, 'users', ['suspended_at'])) ? 'AND u.suspended_at IS NULL' : ''}
     ORDER BY score DESC, u.first_name ASC`,
    [user.chapterId, boardRole]
  );

  if (!ranking) {
    // Everyone, alphabetical, no positions and no points.
    const hide = new Set();
    if (await privacy.ready(pool)) {
      const b = await pool.query('SELECT blocker_id, blocked_id FROM member_blocks WHERE blocker_id = $1 OR blocked_id = $1', [user.id]);
      b.rows.forEach(x => { hide.add(x.blocker_id); hide.add(x.blocked_id); });
      hide.delete(user.id);
    }
    const everyone = scored.rows.filter(r => !hide.has(r.id)).sort((a, b) => `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`));
    return respondSuccess(res, 200, { data: { ranking: false, mine: null, count: everyone.length, top: everyone.slice(0, 300).map(r => ({ userId: r.id, firstName: r.first_name, lastName: r.last_name })) } });
  }

  const ranked = scored.rows.map((row, i) => ({
    rank: i + 1,
    userId: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    score: Number(row.score),
  }));

  const mine = ranked.find(r => r.userId === user.id) || null;

  // Someone you've blocked (or who blocked you) doesn't appear on your board.
  const hidden = new Set();
  if (await privacy.ready(pool)) {
    const b = await pool.query('SELECT blocker_id, blocked_id FROM member_blocks WHERE blocker_id = $1 OR blocked_id = $1', [user.id]);
    b.rows.forEach(x => { hidden.add(x.blocker_id); hidden.add(x.blocked_id); });
    hidden.delete(user.id);
  }

  return respondSuccess(res, 200, { data: { ranking: true, top: ranked.filter(r => !hidden.has(r.userId)).slice(0, 10), mine } });
}

module.exports = { handle };
