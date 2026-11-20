// Investors and mentors are partners: they must only ever reach the partner endpoints, never the member
// directory, messages or anything else. The saved login can be out of date (the role is set when an admin
// approves them), so the role is also looked up in the database (cached for 30 seconds).

const PARTNER_ROLES = ['investor', 'mentor'];
const ALLOWED_FOR_PARTNERS = ['partners', 'profile', 'notifications', 'investors'];   // profile = their own only (see profile.js)
// Mentors can also look at these parts of the student hub, read only. Nothing that lists other members
// (directory, messages, community rooms) is on this list. The leaderboard and problems do show names; the team chose that.
const READ_ONLY_FOR_PARTNERS = ['learn', 'opportunities', 'announcements', 'sessions', 'memberships', 'leaderboard', 'problems'];
// Pages with no member names: open to a mentor even before approval. The rest need approval.
const OPEN_BEFORE_APPROVAL = ['learn', 'opportunities', 'announcements', 'sessions', 'memberships'];
// Employers post jobs and internships for students. They only ever reach their own posts and account.
const EMPLOYER_ROLES = ['employer'];
const ALLOWED_FOR_EMPLOYERS = ['opportunities', 'profile', 'notifications', 'privacy', 'feedback', 'verification'];
// Invited co-founders: only their own project, messages with their team, tools, opportunities and announcements.
const COFOUNDER_ROLES = ['cofounder'];
const ALLOWED_FOR_COFOUNDERS = ['cofounder-team', 'projects', 'messages', 'tools', 'opportunities', 'announcements', 'profile', 'notifications', 'privacy', 'feedback', 'verification'];
const cache = new Map();
const TTL_MS = 30 * 1000;

async function currentRole(pool, userId) {
  const hit = cache.get(userId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.role;
  try {
    const r = await pool.query('SELECT role FROM users WHERE id = $1', [userId]);
    const role = r.rows[0] ? r.rows[0].role : null;
    cache.set(userId, { role, at: Date.now() });
    return role;
  } catch (e) { return null; }
}

function forgetRole(userId) { cache.delete(userId); approvedCache.delete(userId); }

// Has the team approved this person's application? Cached for 30 seconds, like the role.
const approvedCache = new Map();
async function isApproved(pool, userId) {
  const hit = approvedCache.get(userId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.ok;
  let ok = false;
  try { ok = !!(await pool.query(`SELECT 1 FROM partner_applications WHERE user_id = $1 AND status = 'approved' LIMIT 1`, [userId])).rows[0]; } catch (e) { ok = false; }
  approvedCache.set(userId, { ok, at: Date.now() });
  return ok;
}
const isPartnerRole = (role) => PARTNER_ROLES.includes(role);

module.exports = { COFOUNDER_ROLES, ALLOWED_FOR_COFOUNDERS, EMPLOYER_ROLES, ALLOWED_FOR_EMPLOYERS, PARTNER_ROLES, ALLOWED_FOR_PARTNERS, READ_ONLY_FOR_PARTNERS, OPEN_BEFORE_APPROVAL, currentRole, isApproved, forgetRole, isPartnerRole };
