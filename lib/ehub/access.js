const { verifyToken, respondError } = require('../auth');

// Roles, from least to most access: community_member, cohort_member,
// chapter_admin, super_admin, mentor (mentor is scoped separately,
// not part of this ladder).
function requireAuth(req, res) {
  const user = verifyToken(req);
  if (!user) {
    respondError(res, 401, 'Unauthorized');
    return null;
  }
  return user;
}

function requireRole(req, res, allowedRoles) {
  const user = requireAuth(req, res);
  if (!user) return null;
  if (!allowedRoles.includes(user.role)) {
    respondError(res, 403, 'Forbidden');
    return null;
  }
  return user;
}

// A chapter_admin may only act on their own chapter; a super_admin
// may act on any chapter. Call after requireRole has confirmed the
// user is one of those two roles.
function canActOnChapter(user, chapterId) {
  if (user.role === 'super_admin') return true;
  if (user.role === 'chapter_admin') return user.chapterId === chapterId;
  return false;
}

module.exports = { requireAuth, requireRole, canActOnChapter };
