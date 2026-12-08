// The "Co-builders wanted" board: who counts, in one place (used by the directory and the profile).
// A member is on the board when they are open to co-build, or looking for a role, a team member,
// or a collaborator or help on a task. "Looking for a mentor", "Just exploring" or "Open to networking" alone do not count.

const WANTED_OPTIONS = [
  'Looking for a co-builder',
  'Looking to join an existing project',
  'Looking for a technical collaborator',
  'Looking for a business or product collaborator',
  'Looking for a team member (not a co-founder)',
  'Looking for help on a task or short project',
];

// A board post is "complete" when they say what they are building and who they need.
const hasText = (v) => !!v && String(v).trim().length > 0;
const isComplete = (row) => !!row && hasText(row.what_building) && hasText(row.looking_for_role);
// Said they want to co-build or build a team (the nudge to finish the post goes to these members).
function wantsTeam(row) {
  if (!row) return false;
  if (row.open_to_co_build === true) return true;
  return (row.looking_for_options || []).some(o => WANTED_OPTIONS.includes(o));
}
// On the board: a complete post, and not answered with only "Just exploring" or "Looking for a mentor".
function isWanted(row) {
  if (!isComplete(row)) return false;
  const opts = row.looking_for_options || [];
  return opts.length === 0 || opts.some(o => WANTED_OPTIONS.includes(o));
}

// "Open to work & volunteering": the other side of the board. Members say what they can offer.
const OFFER_OPTIONS = [
  'Open to work',
  'Open to volunteer',
  'Open to freelance or paid gigs',
  'Open to internships',
];

function isOffering(row) {
  return !!row && (row.offering_options || []).some(o => OFFER_OPTIONS.includes(o));
}

module.exports = { WANTED_OPTIONS, isWanted, isComplete, wantsTeam, OFFER_OPTIONS, isOffering };
