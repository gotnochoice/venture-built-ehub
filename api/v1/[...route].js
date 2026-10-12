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

const resourceHandlers = {
  chapters, cohorts, weeks, memberships, sessions, users, rsvps,
  assignments, submissions, profile, directory, connections,
  resources: resourceLibrary,
};

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;

  const segments = Array.isArray(req.query.route)
    ? req.query.route
    : [req.query.route].filter(Boolean);
  const [resource, id, sub, subId] = segments;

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
