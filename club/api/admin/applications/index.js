const { createResourceHandler } = require('../../../lib/adminResource');

const cohortHandler = createResourceHandler('applications');
const clubHandler = createResourceHandler('club_applications');
const campusAmbassadorHandler = createResourceHandler('campus_ambassador_applications');
const creativeHandler = createResourceHandler('creative_applications');
const failedHandler = createResourceHandler('application_submission_failures');

// Same route, same function slot, serves the Cohort, Club, Campus
// Ambassador, Creatives and Failed Submissions boards - pass ?kind=club,
// ?kind=campus-ambassador, ?kind=creative or ?kind=failed to get those; no
// kind (or any other value) is the Cohort board.
module.exports = async (req, res) => {
  const kind = req.query && req.query.kind;
  const handler = kind === 'club' ? clubHandler
    : kind === 'campus-ambassador' ? campusAmbassadorHandler
    : kind === 'creative' ? creativeHandler
    : kind === 'failed' ? failedHandler
    : cohortHandler;
  return handler(req, res);
};
