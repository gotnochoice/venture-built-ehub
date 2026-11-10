// The "Co-builders wanted" board: who counts, in one place (used by the directory and the profile).
// A member is on the board when they are open to co-build, or looking for a role, a team member,
// a collaborator, help on a task, or a mentor. "Just exploring" or "Open to networking" alone do not count.

const WANTED_OPTIONS = [
  'Looking for a co-builder',
  'Looking to join an existing project',
  'Looking for a technical collaborator',
  'Looking for a business or product collaborator',
  'Looking for a mentor',
  'Looking for a team member (not a co-founder)',
  'Looking for help on a task or short project',
];

function isWanted(row) {
  if (!row) return false;
  if (row.open_to_co_build === true) return true;
  if (row.looking_for_role && String(row.looking_for_role).trim()) return true;
  return (row.looking_for_options || []).some(o => WANTED_OPTIONS.includes(o));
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

module.exports = { WANTED_OPTIONS, isWanted, OFFER_OPTIONS, isOffering };
