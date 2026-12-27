const { createResourceHandler } = require('../../../lib/adminResource');

const cohortHandler = createResourceHandler('applications');
const clubHandler = createResourceHandler('club_applications');
const campusAmbassadorHandler = createResourceHandler('campus_ambassador_applications');

// Same route, same function slot, serves the Cohort, Club and Campus
// Ambassador boards - pass ?kind=club or ?kind=campus-ambassador to get
// those; no kind (or any other value) is the Cohort board.
module.exports = async (req, res) => {
  const kind = req.query && req.query.kind;
  const handler = kind === 'club' ? clubHandler : kind === 'campus-ambassador' ? campusAmbassadorHandler : cohortHandler;
  return handler(req, res);
};
