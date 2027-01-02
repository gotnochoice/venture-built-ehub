// The Club class runs in order. Members can see every module, lesson and assignment (title, what it is about, how long the
// video is), but a lesson's video and test only open once the lesson before it has been handed in (its class test passed), and
// a module's assignment opens once every lesson up to and including that module has been handed in. Admins can open anything.
// (Only the Cohort's learning materials are fully open; see useLearning.ts.) LOCK_IN_ORDER = false would open everything.
//
// "Handed in" means any hand-in at all: passed and approved, waiting for the team, or sent back to fix. Waiting for the
// team never holds a member up.

const ADMIN_ROLES = ['chapter_admin', 'super_admin'];
const LOCK_IN_ORDER = true;

// Course order: by module, lessons before assignments, lessons in the order of the starter course (clubLessonsSeed.js), then
// anything the team added, oldest first. Rows need week_number, kind, title and created_at.
function courseSort(rows) {
  const { ORDER } = require('./clubLessonsSeed');
  const pos = (r) => (r.kind === 'lesson' ? ORDER.get(String(r.title || '').trim().toLowerCase()) : undefined) ?? 100000;
  return rows.slice().sort((a, b) => (a.week_number - b.week_number) || (Number(a.kind !== 'lesson') - Number(b.kind !== 'lesson'))
    || (pos(a) - pos(b)) || (new Date(a.created_at) - new Date(b.created_at)));
}

// Every lesson and assignment of a Club class in course order, with this member's status and whether it is locked.
// Returns { items: [{ id, kind, weekId, weekNumber, title, handedIn, status, locked, lockedBy }], byId: Map }.
async function clubLocks(pool, cohortId, userId, role) {
  const rows = courseSort((await pool.query(
    `SELECT a.id, COALESCE(a.kind, 'task') AS kind, a.title, a.week_id, w.week_number, a.created_at,
            (SELECT x.status FROM submissions x WHERE x.assignment_id = a.id AND x.submitted_by = $2 ORDER BY x.created_at DESC LIMIT 1) AS my_status
       FROM assignments a JOIN weeks w ON w.id = a.week_id
      WHERE w.cohort_id = $1 ORDER BY w.week_number, (COALESCE(a.kind, 'task') <> 'lesson'), a.created_at`, [cohortId, userId])).rows);
  const admin = ADMIN_ROLES.includes(role);
  const items = rows.map(r => ({ id: r.id, kind: r.kind, weekId: r.week_id, weekNumber: r.week_number, title: r.title, createdAt: r.created_at, handedIn: !!r.my_status,
    status: r.my_status === 'approved' ? 'done' : r.my_status === 'needs_revision' ? 'sent_back' : r.my_status ? 'submitted' : 'todo', locked: false, lockedBy: null }));
  if (!admin && LOCK_IN_ORDER) {
    const lessons = items.filter(i => i.kind === 'lesson');
    let waitingOn = null;   // the first lesson not handed in yet: everything after it stays locked
    for (const l of lessons) {
      if (waitingOn) { l.locked = !l.handedIn; l.lockedBy = l.locked ? waitingOn.title : null; }
      if (!l.handedIn && !waitingOn) waitingOn = l;
    }
    for (const t of items.filter(i => i.kind !== 'lesson')) {
      if (t.handedIn) continue;
      const before = lessons.find(l => l.weekNumber <= t.weekNumber && !l.handedIn);
      if (before) { t.locked = true; t.lockedBy = before.title; }
    }
  }
  return { items, byId: new Map(items.map(i => [i.id, i])) };
}

// For one assignment (lesson or task): null when this member may open and hand it in, or a message saying what to finish
// first. Only Club classes (kind 'club_track') are locked; the Cohort keeps its own rules.
async function lockFor(pool, assignmentId, user) {
  if (ADMIN_ROLES.includes(user.role)) return null;
  const a = (await pool.query(
    `SELECT w.cohort_id, c.kind FROM assignments a JOIN weeks w ON w.id = a.week_id JOIN cohorts c ON c.id = w.cohort_id WHERE a.id = $1`, [assignmentId])).rows[0];
  if (!a || a.kind !== 'club_track') return null;
  const { byId } = await clubLocks(pool, a.cohort_id, user.id, user.role);
  const it = byId.get(assignmentId);
  return it && it.locked ? `Finish “${it.lockedBy}” first. This opens when that lesson is handed in.` : null;
}

module.exports = { clubLocks, lockFor, courseSort };
