// Badges and the first-week quest. Everything is worked out from things the hub already recorded (posts, modules,
// connections, journal entries...), so nothing is self-reported and no new table is needed. Anything whose table
// does not exist yet simply counts as zero.

const QUEST = ['first_post', 'learner', 'connector', 'journey', 'problem'];

const BADGES = [
  { key: 'first_post', title: 'First hello',      desc: 'Posted in a Community room',                 goal: 1, quest: 'Say hello in Community' },
  { key: 'learner',    title: 'Learner',          desc: 'Finished a Learn module',                    goal: 1, quest: 'Finish a Learn module' },
  { key: 'connector',  title: 'Connector',        desc: 'Reached out to another member',              goal: 1, quest: 'Send a connection request' },
  { key: 'journey',    title: 'Journey keeper',   desc: 'Logged something in My Journey',             goal: 1, quest: 'Log something in My Journey' },
  { key: 'problem',    title: 'Problem spotter',  desc: 'Marked a problem you care about',            goal: 1, quest: 'Pick a problem you care about' },
  { key: 'networker',  title: 'Networker',        desc: 'Connected with 3 members',                   goal: 3 },
  { key: 'consistent', title: 'Consistent',       desc: 'Logged in My Journey 3 times',               goal: 3 },
  { key: 'builder',    title: 'Builder',          desc: 'Added a project',                            goal: 1 },
  { key: 'profile',    title: 'Profile pro',      desc: 'Added a bio, interests and a photo',         goal: 1 },
  { key: 'inviter',    title: 'Inviter',          desc: 'A friend joined with your invite link',      goal: 1 },
  { key: 'quest',      title: 'First week done',  desc: 'Completed the first-week quest',             goal: 1 },
];

async function n(pool, sql, params) {
  try { return (await pool.query(sql, params)).rows[0].n || 0; } catch (e) { return 0; }
}

// -> { badges: [{key,title,desc,goal,count,done,quest?}], quest: {steps, done, total, complete} }
async function compute(pool, userId) {
  const [posts, learned, sent, accepted, journey, problems, projects, prof, invited] = await Promise.all([
    n(pool, 'SELECT COUNT(*)::int AS n FROM forum_messages WHERE sender_id = $1 AND deleted_at IS NULL', [userId]),
    n(pool, 'SELECT COUNT(*)::int AS n FROM learn_completions WHERE user_id = $1', [userId]),
    n(pool, 'SELECT COUNT(*)::int AS n FROM connections WHERE requester_id = $1', [userId]),
    n(pool, `SELECT COUNT(*)::int AS n FROM connections WHERE status = 'accepted' AND (requester_id = $1 OR recipient_id = $1)`, [userId]),
    n(pool, 'SELECT COUNT(*)::int AS n FROM builder_log_entries WHERE user_id = $1', [userId]),
    n(pool, 'SELECT COUNT(*)::int AS n FROM problem_interests WHERE user_id = $1', [userId]),
    n(pool, 'SELECT COUNT(*)::int AS n FROM project_members WHERE user_id = $1', [userId]),
    n(pool, `SELECT COUNT(*)::int AS n FROM profiles WHERE user_id = $1 AND COALESCE(bio, '') <> '' AND COALESCE(array_length(interests, 1), 0) > 0 AND COALESCE(profile_image_url, '') <> ''`, [userId]),
    n(pool, 'SELECT COUNT(*)::int AS n FROM users WHERE referred_by = $1', [userId]),
  ]);
  const counts = { first_post: posts, learner: learned, connector: sent, networker: accepted, journey, consistent: journey, problem: problems, builder: projects, profile: prof, inviter: invited };
  const badges = BADGES.map(b => {
    const count = b.key === 'quest' ? 0 : (counts[b.key] || 0);
    return { ...b, count: Math.min(count, b.goal), done: b.key === 'quest' ? false : count >= b.goal };
  });
  const byKey = Object.fromEntries(badges.map(b => [b.key, b]));
  const steps = QUEST.map(k => ({ key: k, title: byKey[k].quest, done: byKey[k].done }));
  const done = steps.filter(s => s.done).length;
  const complete = done === steps.length;
  byKey.quest.done = complete; byKey.quest.count = complete ? 1 : 0;
  return { badges, quest: { steps, done, total: steps.length, complete } };
}

// Just the earned ones, for showing on someone's profile.
const earned = (c) => c.badges.filter(b => b.done).map(b => ({ key: b.key, title: b.title, desc: b.desc }));

module.exports = { compute, earned, BADGES, QUEST };
