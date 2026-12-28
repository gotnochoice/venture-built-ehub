const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');
const { hasColumns } = require('./schemaCheck');
const privacy = require('./privacy');
const { WEIGHTS, AWARD_KINDS, GIVE_KINDS, cohortScores, CLUB_WEIGHTS, CLUB_AWARD_KINDS, clubScores } = require('./scoring');
const { requireRole, canActOnChapter } = require('./access');

// GET /api/v1/leaderboard
//
// Effort only - never venture size or outcome. The Cohort board counts from the cohort's start (cohortScores) and the
// Club board from the Club class's start (clubScores): both in scoring.js. Anyone else falls back to a 90-day count.
// Returns the public top 10 plus the caller's own rank/score even when they're outside it, so someone can see where
// they stand without the whole chapter being visible to them (see the Member and Admin Plan's "protect a beginner
// from looking last" concern).
//
// Cohort and Club are scored separately, not pooled into one ranking -
// their programs have different goals/curricula, so a Club member's
// effort shouldn't be judged against a Cohort member's and vice versa.
// A community member has no leaderboard at all yet (ranked roles below).
const RANKED_ROLES = ['cohort_member', 'club_member'];

// Ranking is OFF by default (and until database/migrations/settings_v1.sql has run): the board lists everyone in the
// programme in name order, with no positions or points, so nobody feels left behind before sessions start.
// An admin turns ranking on from the Overview page.
async function rankingOn(pool) {
  try { const r = await pool.query(`SELECT value FROM hub_settings WHERE key = 'leaderboard_ranking'`); return !!(r.rows[0] && r.rows[0].value === true); }
  catch (e) { return false; }
}

// The Club board is a choice for people moved across from the Community: they start hidden and switch themselves on.
// Anyone with no row in leaderboard_optin (or before community_merge_v1.sql has run) is shown, as before.
async function optInReady(pool) { return hasColumns(pool, 'leaderboard_optin', ['user_id', 'opted_in']); }
// Nobody can hide from the board any more (decided Dec 2026): everyone in the Club class is shown. The old choices are kept
// in leaderboard_optin but no longer used; set HONOUR_OPTOUT to true to bring the choice back.
const HONOUR_OPTOUT = false;
async function optedOutSet(pool) {
  if (!HONOUR_OPTOUT || !(await optInReady(pool))) return new Set();
  const r = await pool.query('SELECT user_id FROM leaderboard_optin WHERE opted_in = false');
  return new Set(r.rows.map(x => x.user_id));
}

async function handle(req, res) {
  const pool = getPool();
  const user = requireAuth(req, res);
  if (!user) return;

  // A Club member chooses whether to appear on the Club leaderboard.
  if (req.method === 'POST' && (req.body || {}).action === 'board-optin') {
    if (!(await optInReady(pool))) return respondError(res, 503, 'This is not switched on yet. Ask an admin to run the Setup check.');
    const me = (await pool.query('SELECT role FROM users WHERE id = $1', [user.id])).rows[0];
    if (!me || me.role !== 'club_member') return respondError(res, 400, 'Only Club members have a Club leaderboard to join.');
    const on = req.body.on === true;
    await pool.query(
      `INSERT INTO leaderboard_optin (user_id, opted_in) VALUES ($1, $2)
       ON CONFLICT (user_id) DO UPDATE SET opted_in = EXCLUDED.opted_in, updated_at = CURRENT_TIMESTAMP`, [user.id, on]);
    return respondSuccess(res, 200, { data: { optedIn: on } });
  }

  // Admin switch for ranking (super admin: it applies to every chapter).
  if (req.method === 'POST' && (req.body || {}).action === 'set-ranking') {
    if (user.role !== 'super_admin') return respondError(res, 403, 'Only a super admin can change this.');
    try {
      await pool.query(
        `INSERT INTO hub_settings (key, value, updated_by) VALUES ('leaderboard_ranking', $1::jsonb, $2)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW(), updated_by = EXCLUDED.updated_by`, [JSON.stringify(req.body.on === true), user.id]);
    } catch (e) {
      if (e && e.code === '42P01') return respondError(res, 503, 'Run database/migrations/settings_v1.sql in Supabase first.');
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

  // ---- admin: the full Cohort ranking with every part of each score, and points awarded by hand ----
  const q = req.query || {}, body = req.body || {};
  if ((req.method === 'GET' && q.admin) || (req.method === 'POST' && ['award', 'delete-award'].includes(body.action))) {
    const admin = requireRole(req, res, ['super_admin', 'chapter_admin']); if (!admin) return;
    const cohortId = q.cohortId || body.cohortId;
    const co = (await pool.query('SELECT id, chapter_id, name, kind, starts_on, created_at FROM cohorts WHERE id = $1', [cohortId])).rows[0];
    if (!co) return respondError(res, 404, 'Cohort not found');
    if (!canActOnChapter(admin, co.chapter_id)) return respondError(res, 403, 'You can only use your own chapter');
    // The Club board: everyone in the Club class (including people who chose to be hidden from other members), scored from
    // the class's start date: lesson tests, written answers, assignments, Builder Log, and bonus points given here.
    if (co.kind === 'club_track') {
      const awardsOnC = await hasColumns(pool, 'score_adjustments', ['cohort_id', 'user_id', 'points']);
      if (req.method === 'POST') {
        if (!awardsOnC) return respondError(res, 503, 'Adding points is not switched on yet. Run the Setup check on the admin home and click Fix it for me.');
        if (body.action === 'delete-award') {
          await pool.query('DELETE FROM score_adjustments WHERE id = $1 AND cohort_id = $2', [body.id, co.id]);
          return respondSuccess(res, 200, { data: { ok: true } });
        }
        const points = Math.trunc(Number(body.points));
        if (!Number.isFinite(points) || points < 1 || points > CLUB_WEIGHTS.bonusMax) return respondError(res, 400, `A Club bonus is a whole number from 1 to ${CLUB_WEIGHTS.bonusMax}.`);
        const m = (await pool.query(`SELECT 1 FROM memberships WHERE cohort_id = $1 AND user_id = $2 AND status IN ('admitted', 'graduated')`, [co.id, body.userId])).rows[0];
        if (!m) return respondError(res, 400, 'That person is not in the Club class.');
        const r = await pool.query(
          `INSERT INTO score_adjustments (cohort_id, user_id, kind, points, reason, created_by) VALUES ($1, $2, 'bonus', $3, $4, $5) RETURNING id`,
          [co.id, body.userId, points, String(body.reason || '').trim().slice(0, 200) || null, admin.id]);
        return respondSuccess(res, 201, { data: { id: r.rows[0].id } });
      }
      const out = await optedOutSet(pool);
      const { start, rows } = await clubScores(pool, co);
      const awards = awardsOnC ? (await pool.query(
        `SELECT a.id, a.user_id, a.kind, a.points, a.reason, a.created_at, u.first_name, u.last_name FROM score_adjustments a JOIN users u ON u.id = a.user_id
         WHERE a.cohort_id = $1 AND a.created_at >= $2 ORDER BY a.created_at DESC LIMIT 200`, [co.id, start])).rows : [];
      return respondSuccess(res, 200, { data: { club: true, ranking: await rankingOn(pool), cohort: co.name, cohortId: co.id, since: start, startsOn: co.starts_on || null,
        weights: CLUB_WEIGHTS, kinds: CLUB_AWARD_KINDS, awardsOn: awardsOnC, rows: rows.map(x => ({ ...x, shown: !out.has(x.userId) })),
        shownCount: rows.filter(x => !out.has(x.userId)).length, optInReady: await optInReady(pool),
        awards: awards.map(a => ({ id: a.id, userId: a.user_id, name: `${a.first_name} ${a.last_name}`.trim(), kind: a.kind, points: a.points, reason: a.reason, at: a.created_at })) } });
    }
    const awardsOn = await hasColumns(pool, 'score_adjustments', ['cohort_id', 'user_id', 'points']);
    if (req.method === 'POST') {
      if (!awardsOn) return respondError(res, 503, 'Adding points is not switched on yet. Run database/migrations/score_adjustments_v1.sql in Supabase.');
      if (body.action === 'delete-award') {
        await pool.query('DELETE FROM score_adjustments WHERE id = $1 AND cohort_id = $2', [body.id, co.id]);
        return respondSuccess(res, 200, { data: { ok: true } });
      }
      const points = Math.trunc(Number(body.points)), kind = Object.keys(GIVE_KINDS).includes(body.kind) ? body.kind : 'bonus';
      if (!Number.isFinite(points) || points === 0 || Math.abs(points) > 200) return respondError(res, 400, 'Points must be a whole number between -200 and 200, and not 0.');
      const m = (await pool.query(`SELECT 1 FROM memberships WHERE cohort_id = $1 AND user_id = $2 AND status IN ('admitted', 'graduated')`, [co.id, body.userId])).rows[0];
      if (!m) return respondError(res, 400, 'That person is not in this cohort.');
      const r = await pool.query(
        `INSERT INTO score_adjustments (cohort_id, user_id, kind, points, reason, created_by) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [co.id, body.userId, kind, points, String(body.reason || '').trim().slice(0, 200) || null, admin.id]);
      return respondSuccess(res, 201, { data: { id: r.rows[0].id } });
    }
    const { start, rows } = await cohortScores(pool, co);
    const awards = awardsOn ? (await pool.query(
      `SELECT a.id, a.user_id, a.kind, a.points, a.reason, a.created_at, u.first_name, u.last_name FROM score_adjustments a JOIN users u ON u.id = a.user_id
       WHERE a.cohort_id = $1 ORDER BY a.created_at DESC LIMIT 200`, [co.id])).rows : [];
    return respondSuccess(res, 200, { data: { ranking: await rankingOn(pool), cohort: co.name, since: start, weights: WEIGHTS, kinds: AWARD_KINDS, giveKinds: GIVE_KINDS, awardsOn, rows,
      awards: awards.map(a => ({ id: a.id, userId: a.user_id, name: `${a.first_name} ${a.last_name}`.trim(), kind: a.kind, points: a.points, reason: a.reason, at: a.created_at })) } });
  }

  if (req.method !== 'GET') return respondError(res, 404, 'Not found');
  // A mentor looks at one board at a time (?board=club or cohort) and is not ranked on it.
  // Everyone can see the Club board (Club, Community and Cohort members, mentors, admins); only Club class members are on it.
  // The Cohort board stays separate, with its own scoring: Cohort members see it first, and can switch to the Club board.
  const seesCohort = ['cohort_member', 'mentor', 'chapter_admin', 'super_admin'].includes(user.role);
  const boardRole = seesCohort && !(req.query && req.query.board === 'club') ? 'cohort_member' : 'club_member';
  if (!['community_member', 'member', 'mentor', 'chapter_admin', 'super_admin', ...RANKED_ROLES].includes(user.role)) return respondSuccess(res, 200, { data: { top: [], mine: null } });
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

  // Club board: leave out people who have chosen (or been moved across as) not shown.
  let optedIn = true, optInOn = false;
  if (boardRole === 'club_member') {
    optInOn = HONOUR_OPTOUT && await optInReady(pool);
    const out = await optedOutSet(pool);
    optedIn = !out.has(user.id);
    scored.rows = scored.rows.filter(r => !out.has(r.id));
  }
  const boardFlags = boardRole === 'club_member' ? { optedIn, optInReady: optInOn } : {};

  if (!ranking) {
    // Everyone, alphabetical, no positions and no points.
    const hide = new Set();
    if (await privacy.ready(pool)) {
      const b = await pool.query('SELECT blocker_id, blocked_id FROM member_blocks WHERE blocker_id = $1 OR blocked_id = $1', [user.id]);
      b.rows.forEach(x => { hide.add(x.blocker_id); hide.add(x.blocked_id); });
      hide.delete(user.id);
    }
    const everyone = scored.rows.filter(r => !hide.has(r.id)).sort((a, b) => `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`));
    return respondSuccess(res, 200, { data: { ...boardFlags, board: boardRole === 'club_member' ? 'club' : 'cohort', seesCohort, ranking: false, mine: null, count: everyone.length, top: everyone.slice(0, 300).map(r => ({ userId: r.id, firstName: r.first_name, lastName: r.last_name })) } });
  }

  // The Cohort board is scored from the cohort start (see scoring.js); the Club board from the Club class start (below).
  if (boardRole === 'cohort_member') {
    const mc = (await pool.query(
      `SELECT c.id, c.name, c.starts_on, c.created_at FROM cohorts c WHERE c.kind = 'program' AND c.chapter_id = $1
       ORDER BY (c.id IN (SELECT m.cohort_id FROM memberships m WHERE m.user_id = $2 AND m.status IN ('admitted', 'graduated'))) DESC, (c.status = 'running') DESC, c.created_at DESC LIMIT 1`,
      [user.chapterId, user.id])).rows[0];
    if (mc) {
      const { rows } = await cohortScores(pool, mc);
      const hiddenC = new Set();
      if (await privacy.ready(pool)) {
        const b = await pool.query('SELECT blocker_id, blocked_id FROM member_blocks WHERE blocker_id = $1 OR blocked_id = $1', [user.id]);
        b.rows.forEach(x => { hiddenC.add(x.blocker_id); hiddenC.add(x.blocked_id); }); hiddenC.delete(user.id);
      }
      const pub = (x) => ({ rank: x.rank, userId: x.userId, firstName: x.firstName, lastName: x.lastName, score: x.total });
      const me = rows.find(x => x.userId === user.id);
      return respondSuccess(res, 200, { data: { board: 'cohort', seesCohort, ranking: true, scoring: 'cohort', since: undefined, weights: WEIGHTS,
        top: rows.filter(x => !hiddenC.has(x.userId)).slice(0, 10).map(pub),
        mine: me ? { ...pub(me), of: rows.length, breakdown: { sessions: me.sessions, assignments: me.assignments, strategy: me.strategy, pitched: me.pitches, qa: me.qa, log: me.log, extras: me.bonus } } : null } });
    }
  }

  // The Club board is scored on the Club class (see clubScores in scoring.js). People who chose not to be shown are left out,
  // and the ranks are worked out again without them, so nobody sees a gap. You always see your own points.
  if (boardRole === 'club_member') {
    const cc = (await pool.query(
      `SELECT c.id, c.name, c.starts_on, c.created_at FROM cohorts c WHERE c.kind = 'club_track' AND c.chapter_id = $1
       ORDER BY (c.id IN (SELECT m.cohort_id FROM memberships m WHERE m.user_id = $2 AND m.status IN ('admitted', 'graduated'))) DESC,
                (SELECT COUNT(*) FROM memberships m2 WHERE m2.cohort_id = c.id AND m2.status IN ('admitted', 'graduated')) DESC, c.created_at ASC LIMIT 1`,
      [user.chapterId, user.id])).rows[0];
    if (cc) {
      const out = await optedOutSet(pool);
      const hiddenK = new Set();
      if (await privacy.ready(pool)) {
        const b = await pool.query('SELECT blocker_id, blocked_id FROM member_blocks WHERE blocker_id = $1 OR blocked_id = $1', [user.id]);
        b.rows.forEach(x => { hiddenK.add(x.blocker_id); hiddenK.add(x.blocked_id); }); hiddenK.delete(user.id);
      }
      // ?period=week: the weekly board, from Monday 00:00 Lagos time (resets every Monday so anyone can top it).
      const weekly = req.query && req.query.period === 'week';
      const { start, rows } = await clubScores(pool, cc, weekly ? { since: new Date(require('./awards').lagosWeek(Date.now())) } : {});
      const board = rows.filter(x => !out.has(x.userId));
      board.forEach((x, i) => { x.rank = i > 0 && board[i - 1].total === x.total ? board[i - 1].rank : i + 1; });
      const pub = (x) => ({ rank: x.rank, userId: x.userId, firstName: x.firstName, lastName: x.lastName, score: x.total });
      const me = rows.find(x => x.userId === user.id);
      const meOnBoard = board.find(x => x.userId === user.id);
      return respondSuccess(res, 200, { data: { ...boardFlags, board: 'club', period: weekly ? 'week' : 'all', seesCohort, ranking: true, scoring: 'club', since: start, weights: CLUB_WEIGHTS,
        top: board.filter(x => !hiddenK.has(x.userId)).slice(0, 10).map(pub),
        mine: me ? { ...pub(me), rank: meOnBoard ? meOnBoard.rank : null, of: board.length,
          breakdown: { tests: me.tests, written: me.written, assignments: me.assignments, log: me.log, bonus: me.bonus, lessons: me.counts.lessons } } : null } });
    }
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

  return respondSuccess(res, 200, { data: { ...boardFlags, ranking: true, top: ranked.filter(r => !hidden.has(r.userId)).slice(0, 10), mine } });
}

module.exports = { handle };
