const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, canActOnChapter } = require('./access');
const { hasColumns } = require('./schemaCheck');
const privacy = require('./privacy');

// Projects: any member, any pathway. A project belongs to its owner and
// shows on the profile of everyone on its team.
//
// GET  /api/v1/projects?mine=1                 - projects I own or am on
// GET  /api/v1/projects?userId=...             - someone's projects (same chapter or a connection)
// GET  /api/v1/projects?id=...                 - one project with its team
// POST /api/v1/projects {action:'create', ...fields}     (fields may include problemId: the problem it tackles)
// POST /api/v1/projects {action:'update', id, ...fields}      - owner
// POST /api/v1/projects {action:'delete', id}                 - owner
// POST /api/v1/projects {action:'add-member', id, userId, role} - owner; must be a connection
// POST /api/v1/projects {action:'remove-member', id, userId}  - owner, or yourself to leave
// POST /api/v1/projects {action:'hide'|'unhide', id, note}    - admin (after a report)

const STAGES = ['exploring', 'idea', 'testing', 'prototype', 'product', 'launched'];
const MAX_PROJECTS = 10;
const MAX_TEAM = 12;
const IMAGE_RE = /^https:\/\/[a-z0-9.-]+\.public\.blob\.vercel-storage\.com\/projects\//i;

function clean(body) {
  const out = {};
  const text = (v, max) => {
    if (v === undefined) return undefined;
    const s = v === null ? '' : String(v).trim();
    if (s.length > max) throw new Error(`Please keep that under ${max} characters.`);
    return s || null;
  };
  if (body.name !== undefined) {
    out.name = text(body.name, 120);
    if (!out.name) throw new Error('Give your project a name.');
  }
  for (const [k, max] of [['summary', 200], ['problem', 1500], ['building', 1500]]) {
    const v = text(body[k], max);
    if (v !== undefined) out[k] = v;
  }
  if (body.stage !== undefined) {
    if (!STAGES.includes(body.stage)) throw new Error('Pick a stage.');
    out.stage = body.stage;
  }
  if (body.links !== undefined) {
    const links = (Array.isArray(body.links) ? body.links : []).map(x => String(x || '').trim()).filter(Boolean)
      .map(x => (/^https?:\/\//i.test(x) ? x : 'https://' + x));
    if (links.length > 3) throw new Error('Add up to 3 links.');
    if (links.some(l => l.length > 300 || !/^https?:\/\/[^\s<>"']+\.[^\s<>"']+$/i.test(l))) throw new Error('One of those links doesn\'t look right.');
    out.links = links.length ? links : null;
  }
  if (body.imageUrl !== undefined) {
    const v = body.imageUrl ? String(body.imageUrl).trim() : '';
    if (v && (!IMAGE_RE.test(v) || v.length > 500)) throw new Error('Please upload the image through the hub.');
    out.image_url = v || null;
  }
  return out;
}

async function teamOf(pool, projectIds) {
  if (!projectIds.length) return {};
  const r = await pool.query(
    `SELECT pm.project_id, pm.role, u.id, u.first_name, u.last_name, p.profile_image_url
     FROM project_members pm JOIN users u ON u.id = pm.user_id LEFT JOIN profiles p ON p.user_id = u.id
     WHERE pm.project_id = ANY($1) ORDER BY pm.added_at ASC`,
    [projectIds]
  );
  const map = {};
  r.rows.forEach(m => { (map[m.project_id] = map[m.project_id] || []).push({ id: m.id, first_name: m.first_name, last_name: m.last_name, role: m.role, profile_image_url: m.profile_image_url }); });
  return map;
}

// Can `viewer` see `ownerId`'s work? Same chapter, or connected.
async function canSee(pool, viewer, ownerId) {
  if (viewer.id === ownerId) return true;
  if (['chapter_admin', 'super_admin'].includes(viewer.role)) return true;
  const r = await pool.query(
    `SELECT (SELECT chapter_id FROM users WHERE id = $2) = $3::uuid AS same,
            EXISTS (SELECT 1 FROM connections WHERE status = 'accepted'
              AND ((requester_id = $1 AND recipient_id = $2) OR (requester_id = $2 AND recipient_id = $1))) AS conn`,
    [viewer.id, ownerId, viewer.chapterId || null]
  );
  if (await privacy.isBlocked(pool, viewer.id, ownerId)) return false;
  const allowed = !!(r.rows[0] && (r.rows[0].same || r.rows[0].conn));
  // A member with a limited profile shows their projects only to connections.
  if (allowed && !r.rows[0].conn && (await privacy.ready(pool)) && (await privacy.settingsOf(pool, ownerId)).limitedProfile) return false;
  return allowed;
}

// Program-venture columns arrive with ventures_to_projects_v1.sql.
let programReady = false;
async function selectSql(pool) {
  programReady = await hasColumns(pool, 'projects', ['program_cohort_id']);
  const linkReady = await hasColumns(pool, 'projects', ['problem_id']) && await hasColumns(pool, 'problems', ['id', 'title']);
  const kindReady = programReady && await hasColumns(pool, 'cohorts', ['kind']);
  return `SELECT pr.id, pr.owner_id, pr.name, pr.summary, pr.problem, pr.building, pr.stage, pr.links, pr.image_url,
                 pr.hidden_at, pr.created_at, pr.updated_at, o.first_name AS owner_first, o.last_name AS owner_last
                 ${programReady ? `, pr.program_cohort_id, pc.name AS program_name, ${kindReady ? 'pc.kind' : 'NULL'} AS program_kind` : ''}
                 ${linkReady ? ', pr.problem_id, pb.title AS problem_title' : ''}
          FROM projects pr JOIN users o ON o.id = pr.owner_id
          ${programReady ? 'LEFT JOIN cohorts pc ON pc.id = pr.program_cohort_id' : ''}
          ${linkReady ? 'LEFT JOIN problems pb ON pb.id = pr.problem_id' : ''}`;
}

// The cohort (Cohort or Club Track) a member is admitted to, if any.
async function myProgramCohort(pool, userId) {
  const r = await pool.query(
    `SELECT m.cohort_id FROM memberships m WHERE m.user_id = $1 AND m.status = 'admitted' ORDER BY m.created_at DESC LIMIT 1`,
    [userId]
  );
  return r.rows[0] ? r.rows[0].cohort_id : null;
}

async function listForUser(pool, userId, includeHidden) {
  const r = await pool.query(
    `${await selectSql(pool)}
     WHERE (pr.owner_id = $1 OR pr.id IN (SELECT project_id FROM project_members WHERE user_id = $1))
       ${includeHidden ? '' : 'AND pr.hidden_at IS NULL'}
     ORDER BY ${programReady ? 'pr.program_cohort_id IS NULL,' : ''} pr.updated_at DESC`,
    [userId]
  );
  const team = await teamOf(pool, r.rows.map(p => p.id));
  return r.rows.map(p => ({ ...p, team: team[p.id] || [] }));
}

// "Which problem is this project tackling?" - optional, and only a problem the
// member can see. Returns {skip} when the field wasn't sent or the column isn't there yet.
async function resolveProblemLink(pool, user, body) {
  if (body.problemId === undefined) return { skip: true };
  if (!(await hasColumns(pool, 'projects', ['problem_id'])) || !(await hasColumns(pool, 'problems', ['id']))) return { skip: true };
  if (!body.problemId) return { value: null };
  if (!/^[0-9a-f-]{36}$/i.test(String(body.problemId))) return { error: 'That problem wasn\'t found.' };
  const r = await pool.query(
    'SELECT id FROM problems WHERE id = $1 AND archived = FALSE AND (chapter_id IS NULL OR chapter_id = $2::uuid)',
    [body.problemId, user.chapterId || null]
  );
  return r.rows[0] ? { value: r.rows[0].id } : { error: 'That problem wasn\'t found.' };
}

async function handle(req, res) {
  const pool = getPool();
  const user = requireAuth(req, res);
  if (!user) return;
  if (!(await hasColumns(pool, 'projects', ['id', 'stage', 'hidden_at']))) {
    return respondError(res, 503, 'Projects aren\'t switched on yet.');
  }
  const body = req.body || {};

  // An invited co-founder only ever sees projects they are on, and cannot browse or create projects.
  let limited = false;
  try { limited = ((await pool.query('SELECT role FROM users WHERE id = $1', [user.id])).rows[0] || {}).role === 'cofounder'; } catch (e) { limited = false; }
  if (limited && !(req.method === 'GET' && (req.query.mine || req.query.id))) return respondError(res, 403, 'Co-founder accounts can only see their own project.');

  if (req.method === 'GET') {
    if (req.query.mine) return respondSuccess(res, 200, { data: await listForUser(pool, user.id, true) });
    if (req.query.userId) {
      if (!(await canSee(pool, user, req.query.userId))) return respondError(res, 403, 'You can only see projects of members in your chapter or your connections.');
      return respondSuccess(res, 200, { data: await listForUser(pool, req.query.userId, false) });
    }
    if (req.query.id) {
      const r = await pool.query(`${await selectSql(pool)} WHERE pr.id = $1`, [req.query.id]);
      const p = r.rows[0];
      if (!p) return respondError(res, 404, 'Project not found');
      const team = (await teamOf(pool, [p.id]))[p.id] || [];
      const onTeam = p.owner_id === user.id || team.some(m => m.id === user.id);
      if (p.hidden_at && !onTeam && !['chapter_admin', 'super_admin'].includes(user.role)) return respondError(res, 404, 'Project not found');
      if (limited && !onTeam) return respondError(res, 403, 'You can only see your own project.');
      if (!onTeam && !(await canSee(pool, user, p.owner_id))) return respondError(res, 403, 'You can\'t see this project.');
      return respondSuccess(res, 200, { data: { ...p, team, isOwner: p.owner_id === user.id, onTeam } });
    }
    return respondError(res, 400, 'mine, userId or id is required');
  }

  if (req.method !== 'POST') return respondError(res, 404, 'Not found');
  const { action } = body;

  if (action === 'create') {
    let f;
    try { f = clean(body); } catch (e) { return respondError(res, 400, e.message); }
    if (!f.name) return respondError(res, 400, 'Give your project a name.');
    const link = await resolveProblemLink(pool, user, body);
    if (link.error) return respondError(res, 400, link.error);
    const count = await pool.query('SELECT COUNT(*)::int AS n FROM projects WHERE owner_id = $1', [user.id]);
    if (count.rows[0].n >= MAX_PROJECTS) return respondError(res, 400, `You can have up to ${MAX_PROJECTS} projects.`);
    const r = await pool.query(
      `INSERT INTO projects (owner_id, name, summary, problem, building, stage, links, image_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [user.id, f.name, f.summary || null, f.problem || null, f.building || null, f.stage || 'exploring', f.links || null, f.image_url || null]
    );
    const myRole = body.myRole ? String(body.myRole).trim().slice(0, 80) : null;
    await pool.query('INSERT INTO project_members (project_id, user_id, role) VALUES ($1, $2, $3)', [r.rows[0].id, user.id, myRole || 'Founder']);
    if (!link.skip && link.value) await pool.query('UPDATE projects SET problem_id = $1 WHERE id = $2', [link.value, r.rows[0].id]);
    return respondSuccess(res, 201, { id: r.rows[0].id });
  }

  // Everything below acts on an existing project.
  const pr = await pool.query('SELECT id, owner_id FROM projects WHERE id = $1', [body.id]);
  const project = pr.rows[0];
  if (!project) return respondError(res, 404, 'Project not found');
  const isOwner = project.owner_id === user.id;

  if (action === 'hide' || action === 'unhide') {
    if (!['chapter_admin', 'super_admin'].includes(user.role)) return respondError(res, 403, 'Forbidden');
    const o = await pool.query('SELECT chapter_id FROM users WHERE id = $1', [project.owner_id]);
    if (!canActOnChapter(user, o.rows[0] && o.rows[0].chapter_id)) return respondError(res, 403, 'You can only act on your own chapter');
    await pool.query(`UPDATE projects SET hidden_at = ${action === 'hide' ? 'NOW()' : 'NULL'}, hidden_by = $1 WHERE id = $2`, [action === 'hide' ? user.id : null, project.id]);
    try {
      await pool.query('INSERT INTO moderation_log (admin_id, action, target_user_id, note) VALUES ($1, $2, $3, $4)',
        [user.id, action + '-project', project.owner_id, (body.note || '').toString().slice(0, 500) || null]);
    } catch (e) { /* safety_v1 not run yet */ }
    return respondSuccess(res, 200, { ok: true });
  }

  if (action === 'remove-member') {
    if (!isOwner && body.userId !== user.id) return respondError(res, 403, 'Only the project owner can remove teammates.');
    if (body.userId === project.owner_id) return respondError(res, 400, 'The owner can\'t leave their own project. Delete it instead.');
    await pool.query('DELETE FROM project_members WHERE project_id = $1 AND user_id = $2', [project.id, body.userId]);
    return respondSuccess(res, 200, { ok: true });
  }

  if (!isOwner) return respondError(res, 403, 'Only the project owner can do that.');

  if (action === 'update') {
    let f;
    try { f = clean(body); } catch (e) { return respondError(res, 400, e.message); }
    const link = await resolveProblemLink(pool, user, body);
    if (link.error) return respondError(res, 400, link.error);
    if (!link.skip) f.problem_id = link.value;
    const keys = Object.keys(f);
    if (keys.length) {
      const sets = keys.map((k, i) => `${k} = $${i + 1}`);
      await pool.query(`UPDATE projects SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $${keys.length + 1}`, [...keys.map(k => f[k]), project.id]);
    }
    if (body.myRole !== undefined) {
      await pool.query('UPDATE project_members SET role = $1 WHERE project_id = $2 AND user_id = $3',
        [String(body.myRole || '').trim().slice(0, 80) || null, project.id, user.id]);
    }
    return respondSuccess(res, 200, { ok: true });
  }

  // Mark (or unmark) this as my program venture: one per member, tied to the
  // Cohort or Club Track they're admitted to. Replaces the old My Venture page.
  if (action === 'set-program') {
    if (!(await hasColumns(pool, 'projects', ['program_cohort_id']))) return respondError(res, 503, 'Program ventures aren\'t switched on yet.');
    if (!body.on) {
      await pool.query('UPDATE projects SET program_cohort_id = NULL WHERE id = $1', [project.id]);
      return respondSuccess(res, 200, { ok: true });
    }
    const cohortId = await myProgramCohort(pool, user.id);
    if (!cohortId) return respondError(res, 403, 'Only Club and Cohort members have a program venture.');
    await pool.query('UPDATE projects SET program_cohort_id = NULL WHERE owner_id = $1 AND program_cohort_id = $2', [user.id, cohortId]);
    await pool.query('UPDATE projects SET program_cohort_id = $1 WHERE id = $2', [cohortId, project.id]);
    return respondSuccess(res, 200, { ok: true });
  }

  if (action === 'delete') {
    await pool.query('DELETE FROM projects WHERE id = $1', [project.id]);
    return respondSuccess(res, 200, { ok: true });
  }

  if (action === 'add-member') {
    const { userId } = body;
    const role = body.role ? String(body.role).trim().slice(0, 80) : null;
    if (!userId || userId === user.id) return respondError(res, 400, 'Pick a teammate.');
    const conn = await pool.query(
      `SELECT 1 FROM connections WHERE status = 'accepted'
         AND ((requester_id = $1 AND recipient_id = $2) OR (requester_id = $2 AND recipient_id = $1))`,
      [user.id, userId]
    );
    if (!conn.rows.length) return respondError(res, 403, 'You can only add people you\'re connected with.');
    const size = await pool.query('SELECT COUNT(*)::int AS n FROM project_members WHERE project_id = $1', [project.id]);
    if (size.rows[0].n >= MAX_TEAM) return respondError(res, 400, `A project can have up to ${MAX_TEAM} people.`);
    await pool.query(
      `INSERT INTO project_members (project_id, user_id, role) VALUES ($1, $2, $3)
       ON CONFLICT (project_id, user_id) DO UPDATE SET role = EXCLUDED.role`,
      [project.id, userId, role]
    );
    return respondSuccess(res, 200, { ok: true });
  }

  return respondError(res, 400, 'Unknown action');
}

module.exports = { handle, listForUser };
