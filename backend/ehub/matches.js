// Co-builder matching (Member Connections & Co-Founder Matching).
// The engine reads each member's profile — what they want (looking_for_options, looking_for,
// looking_for_role) and what they offer (skills, offering_options) — and scores the rest of
// their chapter for two-way fit: I want what they give, and they want what I give.
// Suggestions are stored per pair (matches_v1.sql), so re-running never spams anyone.
//
// Matches match the existing request area: /cofounders and the directory stay open for
// browsing; the engine only adds a "suggested for you" row that people may ignore.

const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth } = require('./access');
const { hasColumns } = require('./schemaCheck');
const privacy = require('./privacy');
const { randomUUID: uuidv4 } = require('crypto');

const MAX_CHARS = 500;
const STOP = new Set(['looking', 'the', 'and', 'for', 'a', 'of', 'with', 'to', 'want', 'need', 'join']);

// Normalise a field into comparable tokens. "Looking for a technical collaborator" -> {technical, collaborator}.
function tokens(lists, text) {
  const out = new Set();
  for (const list of lists) {
    for (const item of list || []) {
      for (const w of norm(item)) out.add(w);
    }
  }
  for (const w of norm(text)) out.add(w);
  return out;
}
function norm(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9+#./ ]/g, ' ').split(/\s+/).filter(w => w && !STOP.has(w) && w.length > 2);
}
// Keep the original wording for the reason line ("you wanted Design, they offer it").
const STUDENT_ROLES = ['club_member', 'community_member', 'member', 'cohort_member', 'cofounder', 'chapter_admin', 'super_admin'];

function scorePair(me, peer) {
  const meWant = tokens([me.looking_for_options], `${me.looking_for} ${me.looking_for_role}`);
  const meGive = tokens([me.skills, me.offering_options], me.what_building);
  const peerWant = tokens([peer.looking_for_options], `${peer.looking_for} ${peer.looking_for_role}`);
  const peerGive = tokens([peer.skills, peer.offering_options], peer.what_building);

  const a = [...meWant].filter(w => peerGive.has(w));   // I want it, they have it
  const b = [...peerWant].filter(w => meGive.has(w));   // they want it, I have it
  let score = Math.min(70, a.length * 18 + b.length * 22);
  if (me.open_to_co_build && peer.open_to_co_build) score += 10;
  const sharedInterests = [...tokens([me.interests])] .filter(w => tokens([peer.interests]).has(w));
  score += Math.min(8, sharedInterests.length * 2);
  if (peer.stage && me.stage && String(peer.stage).toLowerCase() === String(me.stage).toLowerCase()) score += 5;
  score = Math.min(100, score);

  // Reasons come from the original option wording, so they read like the profile, not the maths.
  const wantLabel = (t) => [...(me.looking_for_options || []), me.looking_for_role, me.looking_for]
    .find(l => norm(l).includes(t) && String(l || '').trim());
  const giveLabel = (t) => [...(peer.skills || []), ...(peer.offering_options || [])]
    .find(l => norm(l).includes(t) && String(l || '').trim());
  const reasons = [];
  for (const t of a.slice(0, 2)) { const g = giveLabel(t) || t; if (g) reasons.push(`They offer ${g}`); }
  for (const t of b.slice(0, 2)) { const w = wantLabel(t) || t; if (w) reasons.push(`They're looking for ${w}`); }
  if (me.open_to_co_build && peer.open_to_co_build) reasons.push('Both open to co-building');
  for (const w of sharedInterests.slice(0, 3)) { const l = [...me.interests].find(x => norm(x).includes(w) && String(x || '').trim()); if (l) reasons.push(`Shared interest: ${l}`); }
  return { score, reasons: reasons.slice(0, 4) };
}

async function candidates(pool, user) {
  const blocked = await privacy.ready(pool);
  const { rows } = await pool.query(
    `SELECT u.id AS user_id, u.first_name, u.last_name, u.role,
            p.skills, p.offering_options, p.looking_for_options, p.looking_for, p.looking_for_role,
            p.what_building, p.stage, p.interests, p.open_to_co_build, p.profile_image_url
     FROM users u
     JOIN profiles p ON p.user_id = u.id
     WHERE u.chapter_id = $1 AND u.id <> $2 AND u.role = ANY($3::text[]) AND u.suspended_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM member_privacy mp WHERE mp.user_id = u.id AND mp.hide_from_directory = TRUE)
       AND NOT EXISTS (
             SELECT 1 FROM connections c
             WHERE (c.requester_id = $2 AND c.recipient_id = u.id OR c.recipient_id = $2 AND c.requester_id = u.id)
               AND c.status IN ('pending', 'accepted'))
       ${blocked ? privacy.notBlockedSql('$2', 'u.id') : ''}`,
    [user.chapterId, user.id, STUDENT_ROLES]
  );
  return rows;
}

async function handle(req, res) {
  const pool = getPool();
  try {
    const user = requireAuth(req, res);
    if (!user) return;

    if (req.method === 'GET') {
      const ready = await hasColumns(pool, 'profiles', ['match_emails'])
        && await hasColumns(pool, 'match_suggestions', ['user_id']);
      if (!ready) {
        return respondError(res, 409, 'Matching needs database/migrations/matches_v1.sql to run.');
      }
      if (!user.chapterId) return respondSuccess(res, 200, { data: [] });

      const cands = await candidates(pool, user);
      const me = await pool.query(
        `SELECT skills, offering_options, looking_for_options, looking_for, looking_for_role, what_building, stage, interests, open_to_co_build
         FROM profiles WHERE user_id = $1`, [user.id]);
      const myProfile = me.rows[0] || {};
      const hasIntent = !!(myProfile.what_building || (myProfile.looking_for_options || []).length || myProfile.looking_for);

      const scored = cands
        .map(c => ({ peer: c, ...scorePair(myProfile, c) }))
        .filter(x => x.score >= 18)
        .sort((x, y) => y.score - x.score)
        .slice(0, 12);

      // Store new pairs; never create a second suggestion for a pair.
      for (const s of scored) {
        await pool.query(
          `INSERT INTO match_suggestions (id, user_id, peer_id, score, reasons) VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (user_id, peer_id) DO NOTHING`,
          [uuidv4(), user.id, s.peer.user_id, s.score, s.reasons]
        );
      }

      const fresh = await pool.query(
        `SELECT s.peer_id, s.score, s.reasons, s.emailed_at,
                u.first_name, u.last_name, u.role,
                p.what_building, p.stage, p.profile_image_url, p.open_to_co_build, p.skills
         FROM match_suggestions s
         JOIN users u ON u.id = s.peer_id
         JOIN profiles p ON p.user_id = s.peer_id
         WHERE s.user_id = $1 AND s.created_at > NOW() - INTERVAL '30 days'
         ORDER BY s.score DESC LIMIT 8`,
        [user.id]
      );

      const wantRow = await pool.query('SELECT match_emails FROM profiles WHERE user_id = $1', [user.id]);
      return respondSuccess(res, 200, {
        data: fresh.rows.map(m => ({ ...m, emailOptIn: !!wantRow.rows[0] && !!wantRow.rows[0].match_emails })),
        me: { hasIntent, wantsEmail: !!wantRow.rows[0] && !!wantRow.rows[0].match_emails },
      });
    }

    // The prompt for what you're looking for, and whether the engine should email you.
    if (req.method === 'POST' && (req.body || {}).action === 'optin') {
      if (!(await hasColumns(pool, 'profiles', ['match_emails']))) {
        return respondError(res, 409, 'Matching needs database/migrations/matches_v1.sql to run.');
      }
      await pool.query('UPDATE profiles SET match_emails = $2, updated_at = NOW() WHERE user_id = $1', [user.id, !!req.body.on]);
      return respondSuccess(res, 200, { ok: true, wantsEmail: !!req.body.on });
    }

    return respondError(res, 405, 'Method not allowed');
  } catch (e) {
    console.error('[matches]', e && e.message);
    return respondError(res, 500, 'Matching could not run right now. Try again in a moment.');
  }
}

// The morning digest step: one email + one push per opted-in member with fresh, not-yet-sent suggestions.
async function notifyNew(pool) {
  let emailed = 0;
  let notified = 0;
  try {
    if (!(await hasColumns(pool, 'profiles', ['match_emails']))) return { skipped: true };
    const users = await pool.query(
      `SELECT s.user_id, COUNT(*)::int AS n
       FROM match_suggestions s
       JOIN profiles p ON p.user_id = s.user_id
       WHERE p.match_emails = TRUE AND s.emailed_at IS NULL AND s.created_at > NOW() - INTERVAL '24 hours'
       GROUP BY s.user_id`
    );
    for (const row of users.rows) {
      const top = await pool.query(
        `SELECT s.score, s.reasons, u.first_name, u.last_name, u.id
         FROM match_suggestions s JOIN users u ON u.id = s.peer_id
         WHERE s.user_id = $1 AND s.emailed_at IS NULL
         ORDER BY s.score DESC LIMIT 3`,
        [row.user_id]
      );
      if (!top.rows.length) continue;
      const who = await pool.query('SELECT first_name FROM users WHERE id = $1', [row.user_id]);
      const name = (who.rows[0] && who.rows[0].first_name) || 'there';
      const lines = top.rows.map(m =>
        `<li><strong>${require('../email').esc(fullSafe(m))}</strong> — ${Math.round(m.score)}% match${m.reasons && m.reasons.length ? ' · ' + require('../email').esc(m.reasons.slice(0, 2).join(' · ')) : ''}</li>`);
      try {
        await require('../email').sendEmail({
          to: (await pool.query('SELECT email FROM users WHERE id = $1', [row.user_id])).rows[0].email,
          subject: `New co-builders to meet on the Hub (${top.rows.length})`,
          html: `<p>Hi ${require('../email').esc(name)},</p><p>The Hub found ${row.n} member${row.n === 1 ? '' : 's'} who fit what you're building:</p><ul>${lines.join('')}</ul><p><a href="${require('../email').SITE_URL}/cofounders">Open the Hub to say hi →</a></p>`,
          text: `Hi ${name} — the Hub found ${row.n} members who fit what you're building: ${top.rows.map(m => `${fullSafe(m)} (${Math.round(m.score)}%)`).join(', ')}. Open ${require('../email').SITE_URL}/cofounders to say hi.`,
        });
        emailed++;
      } catch (e) { /* email failure never blocks the rest */ }
      try {
        await require('./push').notify(pool, [row.user_id], {
          title: `${top.rows.length} new builder match${top.rows.length === 1 ? '' : 'es'}`,
          body: `${top.rows.map(m => fullSafe(m)).join(', ')} fit what you're building`,
          url: '/cofounders', tag: 'matches', category: 'matches',
        });
        notified++;
      } catch (e) { /* alerts never block the rest */ }
      await pool.query('UPDATE match_suggestions SET emailed_at = NOW() WHERE user_id = $1 AND emailed_at IS NULL', [row.user_id]);
    }
  } catch (e) {
    console.error('[matches]', e && e.message);
    return { error: e && e.message };
  }
  return { emailed, notified };
}

function fullSafe(m) {
  return [m.first_name, m.last_name].filter(Boolean).join(' ') || 'A Hub member';
}

module.exports = { handle, notifyNew };
