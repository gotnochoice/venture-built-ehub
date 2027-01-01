// Cohort and Club members whose class requires the onboarding checklist can only reach the checklist (and a few
// basics) until they finish it. Checked against the database on every request (cached for 20 seconds),
// so an old login cannot get around it. Never throws: if the tables are missing, nobody is locked.

const ALLOWED_WHILE_GATED = ['cohortob', 'profile', 'feedback', 'memberships', 'notifications', 'privacy', 'chapters', 'buddies', 'learn'];
const cache = new Map();
const TTL_MS = 20 * 1000;

// The cohort that is holding this person at the checklist, or null.
async function gatingCohort(pool, userId) {
  try {
    const r = await pool.query(
      `SELECT c.id, c.name, c.kind, m.decided_at, m.created_at
       FROM memberships m JOIN cohorts c ON c.id = m.cohort_id
       JOIN users u ON u.id = m.user_id
       WHERE m.user_id = $1 AND m.status IN ('admitted', 'graduated') AND c.onboarding_required = true
         AND ((c.kind = 'program' AND u.role = 'cohort_member') OR (c.kind = 'club_track' AND u.role = 'club_member'))
         AND NOT EXISTS (SELECT 1 FROM cohort_onboarding o WHERE o.user_id = m.user_id AND o.cohort_id = c.id AND (o.completed_at IS NOT NULL OR o.waived_at IS NOT NULL))
       ORDER BY (c.kind = 'program') DESC, m.created_at DESC LIMIT 1`, [userId]);
    return r.rows[0] || null;
  } catch (e) { return null; }
}

async function isGated(pool, userId) {
  const hit = cache.get(userId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.gated;
  const gated = !!(await gatingCohort(pool, userId));
  cache.set(userId, { gated, at: Date.now() });
  return gated;
}
function forgetGate(userId) { if (userId) cache.delete(userId); else cache.clear(); }

module.exports = { ALLOWED_WHILE_GATED, gatingCohort, isGated, forgetGate };
