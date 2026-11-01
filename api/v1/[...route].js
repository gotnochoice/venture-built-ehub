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
const { applyCors, respondError } = require('../../lib/auth');
const chapters = require('../../lib/ehub/chapters');
const cohorts = require('../../lib/ehub/cohorts');
const weeks = require('../../lib/ehub/weeks');
const memberships = require('../../lib/ehub/memberships');
const sessions = require('../../lib/ehub/sessions');
const users = require('../../lib/ehub/users');
const rsvps = require('../../lib/ehub/rsvps');
const assignments = require('../../lib/ehub/assignments');
const submissions = require('../../lib/ehub/submissions');
const profile = require('../../lib/ehub/profile');
const directory = require('../../lib/ehub/directory');
const connections = require('../../lib/ehub/connections');
const resourceLibrary = require('../../lib/ehub/resources');
const reviews = require('../../lib/ehub/reviews');
const ventures = require('../../lib/ehub/ventures');
const attendance = require('../../lib/ehub/attendance');
const builderLog = require('../../lib/ehub/builderLog');
const leaderboard = require('../../lib/ehub/leaderboard');
const spotlights = require('../../lib/ehub/spotlights');
const pods = require('../../lib/ehub/pods');
const members = require('../../lib/ehub/members');
const announcements = require('../../lib/ehub/announcements');
const messages = require('../../lib/ehub/messages');
const learn = require('../../lib/ehub/learn');
const investors = require('../../lib/ehub/investors');
const problems = require('../../lib/ehub/problems');

const resourceHandlers = {
  chapters, cohorts, weeks, memberships, sessions, users, rsvps,
  assignments, submissions, profile, directory, connections, reviews,
  ventures, attendance, resources: resourceLibrary,
  'builder-log': builderLog, leaderboard, spotlights, pods,
  members, announcements, messages, learn, investors, problems,
};

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;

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

  const handler = resourceHandlers[resource];
  if (!handler) {
    return respondError(res, 404, `Unknown resource: ${resource || '(none)'}`);
  }

  try {
    await handler.handle(req, res, { id, sub, subId });
  } catch (error) {
    console.error(`[api/v1/${segments.join('/')}]`, error);
    if (!res.headersSent) {
      respondError(res, 500, 'Internal server error');
    }
  }
};
