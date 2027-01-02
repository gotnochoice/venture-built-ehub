// Accountability buddies: two members paired to keep each other on track.
// A member opts in (the onboarding checklist asks, and /buddy offers it any time); the engine
// pairs them with an existing opted-in member of the same chapter by profile fit — stage,
// interests, and how close their learning progress sits. Both can see each other's progress
// on /buddy and nudge each other (one nudge per day, phone alert if it's on).

const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');
const { hasColumns } = require('./schemaCheck');
const { randomUUID: uuidv4 } = require('crypto');
const privacy = require('./privacy');

const STUDENT_ROLES = ['club_member', 'community_member', 'member', 'cohort_member', 'cofounder', 'chapter_admin', 'super_admin'];
let readyCache = null;
// Are the tables in place? Checked once per instance; migrations may land anytime.
async function ready() {
  if (!readyCache) {
    const pool = getPool();
    readyCache = (await hasColumns(pool, 'profiles', ['buddy_optin'])) && (await hasColumns(pool, 'accountability_buddies', ['a_id']));
  }
  return readyCache;
}

// Profile fit for pairing: matching stage, shared interests, and learning progress not too far apart.
function fit(mine, theirs) {
  let score = 0;
  if (mine.stage && theirs.stage && String(mine.stage).toLowerCase() === String(theirs.stage).toLowerCase()) score += 6;
  const shared = (mine.interests || []).filter(i => (theirs.interests || []).some(t => String(t).toLowerCase().trim() === String(i).toLowerCase().trim()));
  score += Math.min(12, shared.length * 3);
  const gap = Math.abs((mine.done || 0) - (theirs.done || 0));
  if (gap <= 1) score += 6; else if (gap <= 3) score += 3;
  return { score, shared };
}


async function progressOf(pool, userId) {
  // Learning modules completed, Club class lessons done, assignments handed in, streak in the last week.
  let modulesCount = null, lessons = null, submissions = null;
  try {
    modulesCount = (await pool.query('SELECT COUNT(*)::int AS n FROM learn_completions WHERE user_id = $1', [userId])).rows[0].n;
  } catch (e) { /* learn tables may not exist in ancient databases */ }
  try {
    lessons = (await pool.query('SELECT COUNT(*)::int AS n FROM resource_progress WHERE user_id = $1', [userId])).rows[0].n;
  } catch (e) {}
  try {
    submissions = (await pool.query(`SELECT COUNT(*)::int AS n FROM submissions WHERE submitted_by = $1 AND status = ANY($2)`, [userId, ['submitted', 'approved']])).rows[0].n;
  } catch (e) {}
  let streak = 0;
  try {
    streak = (await pool.query(`SELECT COUNT(*)::int AS n FROM member_days WHERE user_id = $1 AND day > CURRENT_DATE - 7`, [userId])).rows[0].n;
  } catch (e) {}
  return { modulesCount: modulesCount ?? 0, lessons: lessons ?? 0, submissions: submissions ?? 0, activeDays: streak };
}

// Find the best unpaired opted-in member of the same chapter. Keeps a small profile
// load so the pairing stays a cheap query, not a full-directory scan.
async function bestPartner(pool, user) {
  const blocked = await privacy.ready(pool);
  const me = (await pool.query(
    `SELECT p.stage, p.interests FROM profiles p WHERE p.user_id = $1`, [user.id]
  )).rows[0] || {};
  const mine = { ...me, done: (await pool.query('SELECT COUNT(*)::int AS n FROM learn_completions WHERE user_id = $1', [user.id])).rows[0].n };
  const cands = (await pool.query(
    `SELECT u.id AS user_id, u.first_name, u.last_name, p.stage, p.interests
     FROM users u JOIN profiles p ON p.user_id = u.id
     WHERE u.chapter_id = $1 AND u.id <> $2 AND p.buddy_optin = TRUE AND u.role = ANY($3::text[]) AND u.suspended_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM accountability_buddies b WHERE b.status = 'active' AND (b.a_id = u.id OR b.b_id = u.id))
       AND NOT EXISTS (SELECT 1 FROM member_blocks mb WHERE (mb.blocker_id = u.id AND mb.blocked_id = $2) OR (mb.blocked_id = u.id AND mb.blocker_id = $2))
       ${blocked ? privacy.notBlockedSql('$2', 'u.id') : ''}
     LIMIT 40`,
    [user.chapterId, user.id, STUDENT_ROLES]
  )).rows;
  let best = null;
  for (const c of cands) {
    const theirs = { ...c, done: (await pool.query('SELECT COUNT(*)::int AS n FROM learn_completions WHERE user_id = $1', [c.user_id])).rows[0].n };
    const f = fit(mine, theirs);
    if (!best || f.score > best.f.score) best = { peer: c, f };
  }
  return best;
}

// Pair the member if an opted-in unpaired partner exists. Returns {paired, partner} | {queued}.
async function tryPairWithOptIns(pool, user) {
  // Defensive: never let a member hold two active pairs (one row per member is a database rule too).
  const already = (await pool.query(
    `SELECT id, a_id, b_id FROM accountability_buddies WHERE status = 'active' AND (a_id = $1 OR b_id = $1) LIMIT 1`,
    [user.id]
  )).rows[0];
  if (already) {
    const partnerId = already.a_id === user.id ? already.b_id : already.a_id;
    const p = (await pool.query('SELECT u.id AS user_id, u.first_name, u.last_name FROM users u WHERE u.id = $1', [partnerId])).rows[0]
      ?? { user_id: partnerId, first_name: null, last_name: null };
    return { paired: true, partner: p };
  }
  const best = await bestPartner(pool, user);
  if (!best) return { queued: true };
  const pairId = uuidv4();
  const a = user.id < best.peer.user_id ? user.id : best.peer.user_id;
  const b = user.id < best.peer.user_id ? best.peer.user_id : user.id;
  const client = await pool.connect();
  let inserted = false;
  try {
    await client.query('BEGIN');
    // Insert only while NEITHER member already has an active pair (two racing requests land here at once).
    const ins = await client.query(
      `INSERT INTO accountability_buddies (id, a_id, b_id)
       SELECT $1, $2, $3
       WHERE NOT EXISTS (
         SELECT 1 FROM accountability_buddies
         WHERE status = 'active' AND (a_id = ANY($4::uuid[]) OR b_id = ANY($4::uuid[])))`,
      [pairId, a, b, [user.id, best.peer.user_id]]
    );
    inserted = !!ins.rowCount;
    // Buddies can update each other, so pairing establishes the connection messaging needs
    // (DMs only work between accepted connections). Both opted in, so accepted is mutual by
    // construction. A previous 'pending' request between them is accepted; an explicit
    // 'declined' stays declined - nobody is reconnected past an earlier no.
    if (inserted) {
      const upd = await client.query(
        `UPDATE connections SET status = 'accepted'
         WHERE status = 'pending' AND ((requester_id = $1 AND recipient_id = $2) OR (requester_id = $2 AND recipient_id = $1))`,
        [a, b]
      );
      if (!upd.rowCount) {
        await client.query(
          `INSERT INTO connections (id, requester_id, recipient_id, message, status)
           SELECT gen_random_uuid(), $1, $2, 'Accountability buddy pairing', 'accepted'
           WHERE NOT EXISTS (
             SELECT 1 FROM connections c
             WHERE (c.requester_id = $1 AND c.recipient_id = $2) OR (c.requester_id = $2 AND c.recipient_id = $1))`,
          [a, b]
        );
      }
    }
    await client.query('COMMIT');
  } catch (e) {
    try { await client.query('ROLLBACK'); } catch (e2) {}
    throw e;
  } finally { client.release(); }
  if (!inserted) {
    // Someone else paired with them in the same breath: report the existing pair.
    const partnerId = a === user.id ? b : a;
    const p = (await pool.query('SELECT u.id AS user_id, u.first_name, u.last_name FROM users u WHERE u.id = $1', [partnerId])).rows[0]
      ?? { user_id: partnerId, first_name: null, last_name: null };
    return { paired: true, partner: p, raced: true };
  }
  const who = best.peer.first_name || best.peer.last_name || 'a member';
  try {
    await require('./push').notify(pool, [user.id], {
      title: 'Accountability buddy matched',
      body: `${who} is keeping you on track. Find your buddy on /buddy.`,
      url: '/buddy', tag: 'buddy', category: 'buddy',
    });
    await require('./push').notify(pool, [best.peer.user_id], {
      title: 'New accountability buddy',
      body: `${(user.firstName || user.email.split('@')[0])} just joined to keep each other on track. Say hi on /buddy.`,
      url: '/buddy', tag: 'buddy', category: 'buddy',
    });
  } catch (e) { /* alerts never block pairing */ }
  return { paired: true, partner: { user_id: best.peer.user_id, first_name: best.peer.first_name, last_name: best.peer.last_name } };
}

async function handle(req, res) {
  const pool = getPool();
  try {
    const user = requireAuth(req, res);
    if (!user) return;

    if (!(await ready())) {
      return respondError(res, 409, 'Accountability buddies need database/migrations/buddies_v1.sql to run.');
    }

    // My pairing: partner identity + both progress summaries, or the opt-in/queue state.
    if (req.method === 'GET') {
      const optRow = await pool.query('SELECT buddy_optin FROM profiles WHERE user_id = $1', [user.id]);
      const optedIn = !!optRow.rows[0] && !!optRow.rows[0].buddy_optin;
      const pair = (await pool.query(
        `SELECT id, a_id, b_id, nudged_at, created_at FROM accountability_buddies
         WHERE status = 'active' AND (a_id = $1 OR b_id = $1) LIMIT 1`,
        [user.id]
      )).rows[0] ?? null;
      if (!pair) return respondSuccess(res, 200, { data: { paired: null, optedIn } });
      const partnerId = pair.a_id === user.id ? pair.b_id : pair.a_id;
      const partner = (await pool.query(
        `SELECT u.id, u.first_name, u.last_name, u.last_seen_at, p.stage, p.profile_image_url
         FROM users u JOIN profiles p ON p.user_id = u.id WHERE u.id = $1`,
        [partnerId]
      )).rows[0] ?? null;
      // Messaging opens through a connection; report the pair's so the page can offer it if missing.
      const conn = (await pool.query(
        `SELECT status FROM connections
         WHERE (requester_id = $1 AND recipient_id = $2) OR (requester_id = $2 AND recipient_id = $1)
         LIMIT 1`,
        [user.id, partnerId]
      )).rows[0] ?? null;
      return respondSuccess(res, 200, {
        data: {
          paired: {
            partner,
            connectionStatus: conn?.status ?? null,
            since: pair.created_at,
            nudges: pair.nudged_at,
            partnerProgress: await progressOf(pool, partnerId),
            myProgress: await progressOf(pool, user.id),
          },
          optedIn,
        },
      });
    }

    // Opt in (asked during onboarding; /buddy offers it any time) — pairs immediately when someone is waiting.
    if (req.method === 'POST' && (req.body || {}).action === 'optin') {
      const on = !!(req.body || {}).on;
      await pool.query('UPDATE profiles SET buddy_optin = $2, updated_at = NOW() WHERE user_id = $1', [user.id, on]);
      if (!user.chapterId) return respondSuccess(res, 200, { queued: true, reason: 'no-chapter' });
      if (!on) return respondSuccess(res, 200, { optedIn: false });
      const result = await tryPairWithOptIns(pool, user);
      return respondSuccess(res, 200, { optedIn: true, ...result });
    }

    // One nudge per day per pair.
    if (req.method === 'POST' && (req.body || {}).action === 'nudge') {
      const pair = (await pool.query(
        `SELECT id, a_id, b_id, nudged_at FROM accountability_buddies
         WHERE status = 'active' AND (a_id = $1 OR b_id = $1) LIMIT 1`,
        [user.id]
      )).rows[0];
      if (!pair) return respondError(res, 409, "You don't have a buddy yet.");
      const partnerId = pair.a_id === user.id ? pair.b_id : pair.a_id;
      if (pair.nudged_at && (Date.now() - new Date(pair.nudged_at).getTime()) < 20 * 3600e3) {
        return respondError(res, 429, 'You nudged them today. Let the message land before the next one.');
      }
      await pool.query('UPDATE accountability_buddies SET nudged_at = NOW() WHERE id = $1', [pair.id]);
      const first = user.firstName || user.email.split('@')[0];
      try {
        await require('./push').notify(pool, [partnerId], {
          title: 'Your accountability buddy checked in',
          body: `${first} is on it — open /buddy to show your progress.`,
          url: '/buddy', tag: 'buddy-nudge', category: 'buddy',
        });
      } catch (e) { /* alerts never block a nudge */ }
      return respondSuccess(res, 200, { ok: true });
    }

    // Ending the pairing: it closes for both; the other member stays opted in and re-enters the queue.
    if (req.method === 'POST' && (req.body || {}).action === 'end') {
      const pair = (await pool.query(
        `SELECT id, a_id, b_id FROM accountability_buddies WHERE status = 'active' AND (a_id = $1 OR b_id = $1) LIMIT 1`,
        [user.id]
      )).rows[0];
      if (!pair) return respondError(res, 409, "You don't have a buddy yet.");
      const partnerId = pair.a_id === user.id ? pair.b_id : pair.a_id;
      await pool.query(`UPDATE accountability_buddies SET status = 'ended', ended_by = $2 WHERE id = $1`, [pair.id, user.id]);
      await pool.query(`UPDATE profiles SET buddy_paired_at = NULL WHERE user_id = ANY($1::uuid[])`, [[user.id, partnerId]]).catch(() => {});
      const partnerProfile = (await pool.query('SELECT buddy_optin FROM profiles WHERE user_id = $1', [partnerId])).rows[0];
      if (partnerProfile && partnerProfile.buddy_optin) {
        await pool.query(`UPDATE users SET id = id WHERE id = $1`, [partnerId]); // no-op touch
        const partnerName = (await pool.query('SELECT first_name, email FROM users WHERE id = $1', [partnerId])).rows[0] || {};
        const again = await tryPairWithOptIns(pool, { id: partnerId, chapterId: user.chapterId, firstName: partnerName.first_name, email: partnerName.email || '' });
        return respondSuccess(res, 200, { ended: true, partnerRematched: !again.queued });
      }
      return respondSuccess(res, 200, { ended: true, partnerRematched: false });
    }

    return respondError(res, 405, 'Method not allowed');
  } catch (e) {
    console.error('[buddies]', e && e.message);
    return respondError(res, 500, 'Accountability buddies could not run right now. Try again in a moment.');
  }
}

module.exports = { handle };
