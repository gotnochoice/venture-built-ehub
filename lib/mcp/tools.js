// The connector's tools. Every one is READ-ONLY and runs the hub's own admin endpoints as the signed-in admin,
// so the same permissions apply: a chapter admin sees their own chapter, a super admin can pick any.
// Nothing here returns email addresses, private messages, journal entries or assignment write-ups.
const { generateToken } = require('../auth');

const HANDLERS = {
  analytics: () => require('../ehub/analytics'),
  activity: () => require('../ehub/activity'),
  directory: () => require('../ehub/directory'),
  opportunities: () => require('../ehub/opportunities'),
  chapters: () => require('../ehub/chapters'),
  reports: () => require('../ehub/reports'),
  engagement: () => require('../ehub/engagement'),
};

// Call one of the hub's handlers as `admin`, with a throwaway in-memory request, and return { status, body }.
async function run(name, admin, { query = {}, chapterId } = {}) {
  const token = generateToken({ id: admin.id, email: admin.email, role: admin.role, chapterId: chapterId === undefined ? admin.chapter_id : chapterId });
  const req = { method: 'GET', query, body: {}, headers: { authorization: 'Bearer ' + token }, url: '/' };
  let out = { status: 200, body: null };
  const res = {
    headersSent: false, setHeader() {}, end() { return this; },
    status(c) { out.status = c; return this; },
    json(d) { out.body = d; return this; },
  };
  await HANDLERS[name]().handle(req, res, { id: undefined });
  return out;
}
function ok(r) { if (r.status >= 400) throw new Error((r.body && r.body.error) || `The hub said ${r.status}`); return r.body && r.body.data !== undefined ? r.body.data : r.body; }

const CH = { chapterId: { type: 'string', description: 'Chapter id (from list_chapters). Leave out for your own chapter.' } };
const chapterOf = (admin, a) => (a && a.chapterId) || admin.chapter_id;
const need = (c) => { if (!c) throw new Error('Pick a chapter: call list_chapters and pass chapterId.'); return c; };

const TOOLS = [
  {
    name: 'list_chapters', description: 'List the hub\'s chapters (id and name). Use the id for the other tools.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    run: async (admin) => ok(await run('chapters', admin)).map(c => ({ id: c.id, name: c.name, university: c.university_name })),
  },
  {
    name: 'hub_analytics', description: 'Aggregate numbers for a chapter (or "all" if you are a super admin): members by tier, new sign-ups, how many members were active, activation rate, dormant members, weekly trend, popular rooms and problems. Counts only, no names.',
    inputSchema: { type: 'object', properties: { ...CH, days: { type: 'integer', enum: [7, 30, 90], description: 'Period in days (default 30).' } }, additionalProperties: false },
    run: async (admin, a) => ok(await run('analytics', admin, { query: { chapterId: (a.chapterId || (admin.role === 'super_admin' ? 'all' : admin.chapter_id)), days: String(a.days || 30) } })),
  },
  {
    name: 'recent_activity', description: 'The latest things happening in the hub (sign-ups, applications, learning, check-ins, connections, projects, room posts, problems, opportunities, announcements, reports). Names are shown for admin use; private direct messages and journal text are never included.',
    inputSchema: { type: 'object', properties: { ...CH, group: { type: 'string', enum: ['all', 'people', 'learning', 'community', 'posts', 'safety'] }, limit: { type: 'integer', minimum: 1, maximum: 40 } }, additionalProperties: false },
    run: async (admin, a) => {
      const d = ok(await run('activity', admin, { query: { chapterId: (a.chapterId || (admin.role === 'super_admin' ? 'all' : admin.chapter_id)), group: a.group || 'all', limit: String(Math.min(40, a.limit || 25)) } }));
      return Array.isArray(d) ? d.slice(0, 40) : d;
    },
  },
  {
    name: 'co_builders_board', description: 'Members currently on the Co-builders board: what they are building, who they need and how much time they can give. No emails.',
    inputSchema: { type: 'object', properties: { ...CH }, additionalProperties: false },
    run: async (admin, a) => ok(await run('directory', admin, { query: { wanted: '1' }, chapterId: need(chapterOf(admin, a)) })).map(slim),
  },
  {
    name: 'open_to_work_board', description: 'Members who are open to work, volunteering, freelance gigs or internships, with their skills and what they can do. No emails.',
    inputSchema: { type: 'object', properties: { ...CH }, additionalProperties: false },
    run: async (admin, a) => ok(await run('directory', admin, { query: { offering: '1' }, chapterId: need(chapterOf(admin, a)) })).map(slim),
  },
  {
    name: 'list_opportunities', description: 'Opportunities (grants, competitions, hackathons, programmes) posted for a chapter, newest first, with deadlines and status.',
    inputSchema: { type: 'object', properties: { ...CH }, additionalProperties: false },
    run: async (admin, a) => ok(await run('opportunities', admin, { query: { all: '1', chapterId: need(chapterOf(admin, a)) } })).slice(0, 60),
  },
  {
    name: 'engagement_summary', description: 'This week\'s engagement numbers for a chapter: members, active in the last 7 days, weekly check-in answers, digest emails sent and waiting, unconfirmed emails.',
    inputSchema: { type: 'object', properties: { ...CH }, additionalProperties: false },
    run: async (admin, a) => ok(await run('engagement', admin, { query: { summary: '1', chapterId: need(chapterOf(admin, a)) } })),
  },
  {
    name: 'moderation_summary', description: 'Open reports for a chapter as counts only (by type and reason, and how long the oldest has waited). No report text, evidence or names.',
    inputSchema: { type: 'object', properties: { ...CH }, additionalProperties: false },
    run: async (admin, a) => {
      const rows = ok(await run('reports', admin, { query: { chapterId: need(chapterOf(admin, a)), status: 'open' } }));
      const by = (k) => rows.reduce((m, r) => { const v = r[k] || 'unspecified'; m[v] = (m[v] || 0) + 1; return m; }, {});
      const oldest = rows.reduce((o, r) => (!o || new Date(r.created_at) < o ? new Date(r.created_at) : o), null);
      return { open: rows.length, byKind: by('kind'), byReason: by('reason'), oldestOpenDays: oldest ? Math.floor((Date.now() - oldest.getTime()) / 86400000) : null };
    },
  },
  {
    name: 'setup_check', description: 'Is the hub\'s database missing anything the app expects (SQL not run yet)? Returns what is missing, if anything.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    run: async (admin) => ok(await run('analytics', admin, { query: { health: '1' } })),
  },
];

// Member cards: keep what is useful, never an email.
function slim(p) {
  const keep = ['id', 'first_name', 'last_name', 'role', 'department', 'year_level', 'skills', 'what_building', 'looking_for', 'looking_for_role', 'looking_for_options', 'open_to_co_build', 'availability', 'stage', 'interests', 'offering_options', 'offering_note', 'wanted_at', 'offering_at'];
  const o = {}; keep.forEach(k => { if (p[k] !== undefined && p[k] !== null) o[k] = p[k]; });
  Object.keys(p).filter(k => /^(cb_|co_)/.test(k)).forEach(k => { o[k] = p[k]; });   // v2 co-builder post fields
  return o;
}

module.exports = { TOOLS };
