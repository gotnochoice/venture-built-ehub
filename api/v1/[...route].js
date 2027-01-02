// Single catch-all serverless function for the whole eHub API.
//
// Vercel's free plan caps a project at 12 serverless functions, and
// the eHub's full feature set (chapters, cohorts, weeks, sessions,
// assignments, submissions, reviews, ventures...) would need far more
// than that as separate files. Routing everything through one
// function here means the project only ever uses one function slot
// for all current and future eHub resources, no matter how many get
// added. See docs/EHUB_REVIEW.md for the full reasoning.
//
// URL shape: /api/v1/<resource>[/<id>[/<sub-action>]]
// e.g. /api/v1/chapters, /api/v1/cohorts/abc-123/clone-curriculum

const { parse: parseUrl } = require('url');
const { applyCors, respondError } = require('../../backend/auth');
const chapters = require('../../backend/ehub/chapters');
const cohorts = require('../../backend/ehub/cohorts');
const weeks = require('../../backend/ehub/weeks');
const memberships = require('../../backend/ehub/memberships');
const sessions = require('../../backend/ehub/sessions');
const users = require('../../backend/ehub/users');
const rsvps = require('../../backend/ehub/rsvps');
const assignments = require('../../backend/ehub/assignments');
const submissions = require('../../backend/ehub/submissions');
const profile = require('../../backend/ehub/profile');
const directory = require('../../backend/ehub/directory');
const connections = require('../../backend/ehub/connections');
const resourceLibrary = require('../../backend/ehub/resources');
const reviews = require('../../backend/ehub/reviews');
const ventures = require('../../backend/ehub/ventures');
const attendance = require('../../backend/ehub/attendance');
const builderLog = require('../../backend/ehub/builderLog');
const leaderboard = require('../../backend/ehub/leaderboard');
const spotlights = require('../../backend/ehub/spotlights');
const pods = require('../../backend/ehub/pods');
const members = require('../../backend/ehub/members');
const announcements = require('../../backend/ehub/announcements');
const messages = require('../../backend/ehub/messages');
const learn = require('../../backend/ehub/learn');
const investors = require('../../backend/ehub/investors');
const problems = require('../../backend/ehub/problems');
const reports = require('../../backend/ehub/reports');
const projects = require('../../backend/ehub/projects');
const opportunities = require('../../backend/ehub/opportunities');
const tools = require('../../backend/ehub/tools');
const cofounders = require('../../backend/ehub/cofounders');
const cofounderTeam = require('../../backend/ehub/cofounderteam');
const forum = require('../../backend/ehub/forum');
const notifications = require('../../backend/ehub/notifications');
const analytics = require('../../backend/ehub/analytics');
const search = require('../../backend/ehub/search');
const badges = require('../../backend/ehub/badges');
const awards = require('../../backend/ehub/awards');
const privacyApi = require('../../backend/ehub/privacy');
const activity = require('../../backend/ehub/activity');
const partners = require('../../backend/ehub/partners');
const weekly = require('../../backend/ehub/weekly');
const engagement = require('../../backend/ehub/engagement');
const pulse = require('../../backend/ehub/pulse');
const growth = require('../../backend/ehub/growth');
const roster = require('../../backend/ehub/roster');
const feedback = require('../../backend/ehub/feedback');
const matches = require('../../backend/ehub/matches');
const buddies = require('../../backend/ehub/buddies');
const community = require('../../backend/ehub/community');
const cohortob = require('../../backend/ehub/cohortob');
const { ALLOWED_WHILE_GATED, isGated } = require('../../backend/ehub/onboardingGate');
const { COFOUNDER_ROLES, ALLOWED_FOR_COFOUNDERS, EMPLOYER_ROLES, ALLOWED_FOR_EMPLOYERS, PARTNER_ROLES, ALLOWED_FOR_PARTNERS, READ_ONLY_FOR_PARTNERS, OPEN_BEFORE_APPROVAL, currentRole, isApproved } = require('../../backend/ehub/partnerGuard');
const { verifyToken } = require('../../backend/auth');
const { getPool } = require('../../backend/db');
const { isSuspended, SUSPENDED_MESSAGE } = require('../../backend/ehub/suspension');

// Storage guard: nothing a member types should be huge. Caps every string
// field in a JSON body (and list sizes) before any handler touches the
// database, so a pasted novel or a script can't bloat the tables.
const MAX_STRING = 10000;   // e.g. an assignment write-up
const MAX_LIST = 50;        // e.g. skills
function oversized(value, depth = 0) {
  if (depth > 4) return false;
  if (typeof value === 'string') return value.length > MAX_STRING;
  if (Array.isArray(value)) return value.length > MAX_LIST || value.some(v => oversized(v, depth + 1));
  if (value && typeof value === 'object') return Object.values(value).some(v => oversized(v, depth + 1));
  return false;
}

const resourceHandlers = {
  chapters, cohorts, weeks, memberships, sessions, users, rsvps,
  assignments, submissions, profile, directory, connections, reviews,
  ventures, attendance, resources: resourceLibrary,
  'builder-log': builderLog, leaderboard, spotlights, pods,
  members, announcements, messages, learn, investors, problems, reports, projects, opportunities, tools, cofounders, 'cofounder-team': cofounderTeam, forum, notifications, analytics, search, badges, awards, privacy: privacyApi, activity, partners, weekly, engagement, pulse, growth, roster, feedback, matches, buddies, community, cohortob,

  members, announcements, messages, learn, investors, problems, reports, projects, opportunities, tools, cofounders, 'cofounder-team': cofounderTeam, forum, notifications, analytics, search, badges, privacy: privacyApi, activity, partners, weekly, engagement, pulse, growth, roster, feedback, matches, cohortob,
};

const _existsCache = new Map();    // user id -> { ok, at }
async function userStillExists(pool, id) {
  const hit = _existsCache.get(id);
  if (hit && Date.now() - hit.at < 60000) return hit.ok;
  let ok = true;
  try { ok = (await pool.query('SELECT 1 FROM users WHERE id = $1', [id])).rows.length > 0; } catch (e) { return true; }
  _existsCache.set(id, { ok, at: Date.now() });
  return ok;
}

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;

  if (req.body && oversized(req.body)) {
    return respondError(res, 413, 'That is too long. Please shorten it and try again.');
  }

  // Suspended accounts can't use the API at all, whatever their token says.
  const tokenUser = verifyToken(req);
  if (tokenUser && await isSuspended(getPool(), tokenUser.id)) {
    return res.status(403).json({ error: SUSPENDED_MESSAGE, suspended: true });
  }

  // A saved login for an account that no longer exists (deleted, or removed in a clean-up) must not keep working: saving
  // anything would fail halfway with a database error. Answer 401 so the app sends the person back to sign in.
  // If the database cannot be asked right now, let the request through rather than sign everyone out.
  if (tokenUser && !(await userStillExists(getPool(), tokenUser.id))) {
    return res.status(401).json({ error: 'Your saved login is no longer valid. Please sign in again.', signedOut: true });
  }

  // Parsed straight from req.url rather than relying on Vercel's
  // auto-populated req.query.route for this bracket file - on at
  // least one real deployment that injection came back empty for
  // every request regardless of the actual path, which made every
  // resource 404 as "Unknown resource: (none)". Parsing it ourselves
  // works no matter what Vercel does with the dynamic segment, and
  // also means req.query carries the real querystring either way.
  const parsed = parseUrl(req.url, true);
  const pathname = (parsed.pathname || '')
    .replace(/^\/+/, '')
    .replace(/^api\//, '')
    .replace(/^v1(\/|$)/, '')
    .replace(/\/+$/, '');
  const segments = pathname ? pathname.split('/') : [];
  const [resource, id, sub, subId] = segments;
  req.query = { ...req.query, ...parsed.query };

  // Investors and mentors only ever reach the partner endpoints (and their own profile), never the member
  // directory, messages or anything else. Checked against the database role, so an old saved login cannot get around it.
  if (tokenUser) {
    const dbRole = (await currentRole(getPool(), tokenUser.id)) || tokenUser.role;
    if (EMPLOYER_ROLES.includes(dbRole)) {
      const own = resource !== 'profile' || !req.query.userId || req.query.userId === tokenUser.id;
      if (!ALLOWED_FOR_EMPLOYERS.includes(resource) || !own) return respondError(res, 403, 'Employer accounts can post and manage roles, but cannot use the rest of the hub.');
    }
    if (COFOUNDER_ROLES.includes(dbRole)) {
      const own = resource !== 'profile' || !req.query.userId || req.query.userId === tokenUser.id;
      if (!ALLOWED_FOR_COFOUNDERS.includes(resource) || !own) return respondError(res, 403, 'Co-founder accounts can use their project, messages and the shared tools, but not the rest of the hub.');
    }
    if (PARTNER_ROLES.includes(dbRole)) {
      const ownProfileOnly = resource !== 'profile' || !req.query.userId || req.query.userId === tokenUser.id;
      // A mentor can also open a Learn reading inside the hub (a read-only look at one resource).
      const readingOnly = resource === 'resources' && req.method === 'GET' && !!req.query.read;
      const lookOnly = readingOnly || (READ_ONLY_FOR_PARTNERS.includes(resource) && req.method === 'GET' && (OPEN_BEFORE_APPROVAL.includes(resource) || await isApproved(getPool(), tokenUser.id)));
      if (!(ALLOWED_FOR_PARTNERS.includes(resource) || lookOnly) || !ownProfileOnly) {
        return respondError(res, 403, 'Mentors can look at the student hub but not post or change anything there.');
      }
    }
  }

  // Cohort members whose cohort requires the onboarding checklist can only reach the checklist (and a few
  // basics) until they finish it. Checked against the database, so an old saved login cannot get around it.
  if (tokenUser && !ALLOWED_WHILE_GATED.includes(resource) && await isGated(getPool(), tokenUser.id)) {
    return res.status(403).json({ error: 'Please finish your cohort onboarding checklist first.', onboardingRequired: true });
  }

  const handler = resourceHandlers[resource];
  if (!handler) {
    return respondError(res, 404, `Unknown resource: ${resource || '(none)'}`);
  }

  try {
    await handler.handle(req, res, { id, sub, subId });
  } catch (error) {
    console.error(`[api/v1/${segments.join('/')}]`, error);
    if (!res.headersSent) {
      // Admins get a short reason so a problem can be fixed (usually a missing table or column).
      // Everyone else just sees the plain message.
      const isAdmin = tokenUser && ['super_admin', 'chapter_admin'].includes(tokenUser.role);
      const detail = isAdmin && error && error.message ? ` (${String(error.message).replace(/\s+/g, ' ').slice(0, 160)})` : '';
      respondError(res, 500, 'Internal server error' + detail);
    }
  }
};
