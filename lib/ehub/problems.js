const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireAuth, requireRole, canActOnChapter } = require('./access');
const { hasColumns } = require('./schemaCheck');
const privacy = require('./privacy');

// The original hand-curated list. Now seeded into the `problems` table by
// database/migrations/problems_v2.sql; this copy is only served until that has run.
const FALLBACK_PROBLEMS = [
  {
    title: 'Financial Exclusion Still Locks Out a Quarter of Adults',
    sector: 'fintech',
    description: '26% of Nigerians remain formally financially excluded as of 2023, though inclusion rose from 56% to 64% since 2020 (EFInA Access to Finance Survey, 2023). Exclusion is worst in the Northeast (38%) and Northwest (47%); low or irregular income is now the top barrier, cited by 49% of the excluded, up from 31% in 2020.',
    affected: 'Rural and northern Nigerians, informal workers with inconsistent income',
  },
  {
    title: "MSMEs Can't Get Credit",
    sector: 'fintech',
    description: 'Only about 4% of Nigerian MSMEs have access to credit, despite MSMEs making up roughly 84–88% of the national workforce (NBS/PwC MSME surveys, exact figure contested between sources).',
    affected: "Micro and small business owners, the bulk of Nigeria's working population",
  },
  {
    title: 'Post-Harvest Losses Erase Farmer Income',
    sector: 'agriculture',
    description: 'Post-harvest losses in Nigeria range from 15% to over 40% depending on crop (NAERLS/UNIZIK study, 2022–2024), with yam losses in Benue State around 40% and overall annual monetary losses estimated at ₦3.5–5 trillion (ActionAid/OTACCWA). SWOFON, a farmer advocacy group, says this wipes out roughly half of smallholder income.',
    affected: 'Smallholder farmers, especially maize, cassava, tomato, and yam growers',
  },
  {
    title: 'Rural Healthcare Access Lags Far Behind Urban',
    sector: 'healthcare',
    description: 'National doctor-to-patient ratios are disputed (estimates range from 1:2,753 to 1:10,000 depending on source), but rural-specific reporting is clearer: some southern states have one doctor per 30,000 patients, and northern states as bad as 1:45,000 (NMA president, cited in news reports). Patients in some rural areas travel 30+ km to reach care.',
    affected: 'Rural communities, especially in the north',
  },
  {
    title: "Nigeria Has One of the World's Largest Out-of-School Populations",
    sector: 'education',
    description: "UNICEF's 2024 figure puts out-of-school children at 18.3 million nationally (10.2M primary-age, 8.1M secondary-age). One in four Nigerian children is out of school per UNICEF's 2024 MICS-based statement. Three northern states (Kano, Katsina, Jigawa) hold 16% of the primary-age total alone.",
    affected: 'Children nationally, disproportionately concentrated in the north',
  },
  {
    title: 'Last-Mile Delivery Runs on an Unverified, Informal Network',
    sector: 'logistics',
    description: "Nigeria ranks 88th of ~139 countries on the World Bank's 2023 Logistics Performance Index (behind South Africa at 19th, Egypt at 57th). A study in Ogun State found parcels routinely moved through informal transport operators without driver or agent verification, straining a system that handles ~120 million e-commerce orders yearly with no verified failed-delivery-rate data available.",
    affected: 'E-commerce buyers and sellers, informal transport workers',
  },
  {
    title: 'Grid Power Is Unreliable Even Where It Reaches',
    sector: 'energy',
    description: 'National electricity access is 61.2% (World Bank WDI, 2023), leaving Nigeria with the highest number of people without grid access of any country (~85–86 million). The national grid collapsed at least 12 times in 2024 alone, and the World Bank estimates unreliable power costs Nigeria ~2% of GDP.',
    affected: 'Households and businesses nationwide, urban and rural alike',
  },
];

const SECTORS = ['fintech', 'agriculture', 'healthcare', 'education', 'logistics', 'energy', 'climate', 'ecommerce', 'other'];
const PEOPLE_LIMIT = 40;
const ADMIN_ROLES = ['chapter_admin', 'super_admin'];
const UUID_RE = /^[0-9a-f-]{36}$/i;

function cleanFields(body, partial) {
  const out = {};
  const text = (k, max) => (typeof body[k] === 'string' ? body[k].trim().slice(0, max) || null : null);
  if (!partial || 'title' in body) { out.title = text('title', 200); if (!out.title) return { error: 'A problem needs a title' }; }
  if (!partial || 'sector' in body) { if (!SECTORS.includes(body.sector)) return { error: 'Pick a sector' }; out.sector = body.sector; }
  if (!partial || 'description' in body) out.description = text('description', 2000);
  if (!partial || 'affected' in body) out.affected = text('affected', 300);
  if (!partial || 'organisation' in body) out.organisation = text('organisation', 120);
  return { fields: out };
}

// Members can see: published problems open to everyone, or to their chapter.
async function loadVisible(pool, id, user) {
  if (!UUID_RE.test(String(id || ''))) return null;
  const r = await pool.query(
    `SELECT id, chapter_id, title, archived FROM problems
     WHERE id = $1 AND (chapter_id IS NULL OR chapter_id = $2::uuid)`,
    [id, user.chapterId || null]
  );
  return r.rows[0] || null;
}

// GET  /api/v1/problems                         - problems I can see, with interest counts
// GET  /api/v1/problems?id=...                  - one problem: who is interested + projects tackling it
// POST /api/v1/problems {action:'interest', id, interested}   - say (or unsay) "I want to work on this"
// GET  /api/v1/problems?admin=1&chapterId=...   - admin: all problems for a chapter, archived too
// POST /api/v1/problems {action:'create'|'update'|'set-archived', ...}   - admin
//
// People are only listed to members who share a chapter with them or are connected;
// everyone else just sees a count. Interest can be withdrawn at any time.
async function handle(req, res) {
  const user = requireAuth(req, res);
  if (!user) return;
  const pool = getPool();

  if (!(await hasColumns(pool, 'problems', ['id', 'sector', 'archived']))) {
    if (req.method === 'GET' && !req.query.admin) return respondSuccess(res, 200, { data: FALLBACK_PROBLEMS, legacy: true });
    return respondError(res, 503, 'Problems to Solve isn\'t fully switched on yet. Please check back soon.');
  }
  const body = req.body || {};

  // ---- admin list ----
  if (req.method === 'GET' && req.query.admin) {
    if (!requireRole(req, res, ADMIN_ROLES)) return;
    const chapterId = req.query.chapterId;
    if (!chapterId || !canActOnChapter(user, chapterId)) return respondError(res, 403, 'You can only view your own chapter');
    const r = await pool.query(
      `SELECT p.id, p.chapter_id, p.title, p.sector, p.description, p.affected, p.organisation, p.archived, p.created_at,
              (SELECT COUNT(*)::int FROM problem_interests i WHERE i.problem_id = p.id) AS interest_count
       FROM problems p WHERE p.chapter_id = $1 OR p.chapter_id IS NULL
       ORDER BY (p.chapter_id IS NULL) DESC, p.archived ASC, p.created_at ASC`,
      [chapterId]
    );
    return respondSuccess(res, 200, { data: r.rows });
  }

  // ---- member: list ----
  if (req.method === 'GET' && !req.query.id) {
    const r = await pool.query(
      `SELECT p.id, p.title, p.sector, p.description, p.affected, p.organisation, p.chapter_id,
              (SELECT COUNT(*)::int FROM problem_interests i WHERE i.problem_id = p.id) AS interest_count,
              EXISTS (SELECT 1 FROM problem_interests i WHERE i.problem_id = p.id AND i.user_id = $1) AS interested
       FROM problems p
       WHERE p.archived = FALSE AND (p.chapter_id IS NULL OR p.chapter_id = $2::uuid)
       ORDER BY p.created_at ASC`,
      [user.id, user.chapterId || null]
    );
    return respondSuccess(res, 200, { data: r.rows });
  }

  // ---- member: one problem ----
  if (req.method === 'GET') {
    const problem = await loadVisible(pool, req.query.id, user);
    if (!problem || problem.archived) return respondError(res, 404, 'Problem not found');
    const canSuspend = await hasColumns(pool, 'users', ['suspended_at']);
    const priv = await privacy.ready(pool);
    const connected = `EXISTS (SELECT 1 FROM connections c WHERE c.status = 'accepted'
         AND ((c.requester_id = $2 AND c.recipient_id = u.id) OR (c.requester_id = u.id AND c.recipient_id = $2)))`;
    const people = await pool.query(
      `SELECT u.id, u.first_name, u.last_name, u.role, pf.profile_image_url, pf.department
       FROM problem_interests i
       JOIN users u ON u.id = i.user_id
       LEFT JOIN profiles pf ON pf.user_id = u.id
       WHERE i.problem_id = $1 AND u.id <> $2 ${canSuspend ? 'AND u.suspended_at IS NULL' : ''}
         AND (u.chapter_id = $3::uuid OR ${connected})
         ${priv ? privacy.notBlockedSql('$2', 'u.id') + ' ' + privacy.visibleSql('u.id', connected) : ''}
       ORDER BY i.created_at ASC LIMIT ${PEOPLE_LIMIT}`,
      [problem.id, user.id, user.chapterId || null]
    );
    const total = await pool.query(
      `SELECT COUNT(*)::int AS n,
              COUNT(*) FILTER (WHERE i.user_id = $2)::int AS mine
       FROM problem_interests i WHERE i.problem_id = $1`,
      [problem.id, user.id]
    );
    let projects = [];
    if (await hasColumns(pool, 'projects', ['problem_id', 'hidden_at'])) {
      const pr = await pool.query(
        `SELECT pr.id, pr.name, pr.summary, pr.stage, pr.image_url, o.first_name AS owner_first, o.last_name AS owner_last
         FROM projects pr JOIN users o ON o.id = pr.owner_id
         WHERE pr.problem_id = $1 AND pr.hidden_at IS NULL ${canSuspend ? 'AND o.suspended_at IS NULL' : ''}
           AND (o.id = $2 OR o.chapter_id = $3::uuid OR ${connected.replace(/u\.id/g, 'o.id')})
           ${priv ? privacy.notBlockedSql('$2', 'o.id') + ' ' + privacy.visibleSql('o.id', '(o.id = $2 OR ' + connected.replace(/u\.id/g, 'o.id') + ')') : ''}
         ORDER BY pr.updated_at DESC LIMIT 20`,
        [problem.id, user.id, user.chapterId || null]
      );
      projects = pr.rows;
    }
    return respondSuccess(res, 200, {
      data: {
        id: problem.id,
        interest_count: total.rows[0].n,
        interested: total.rows[0].mine > 0,
        people: people.rows,
        others_hidden: Math.max(0, total.rows[0].n - total.rows[0].mine - people.rows.length),
        projects,
      },
    });
  }

  if (req.method !== 'POST') return respondError(res, 404, 'Not found');
  const { action } = body;

  // ---- member: interest ----
  if (action === 'interest') {
    const problem = await loadVisible(pool, body.id, user);
    if (!problem || problem.archived) return respondError(res, 404, 'Problem not found');
    if (body.interested) {
      await pool.query('INSERT INTO problem_interests (problem_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [problem.id, user.id]);
    } else {
      await pool.query('DELETE FROM problem_interests WHERE problem_id = $1 AND user_id = $2', [problem.id, user.id]);
    }
    const n = await pool.query('SELECT COUNT(*)::int AS n FROM problem_interests WHERE problem_id = $1', [problem.id]);
    return respondSuccess(res, 200, { interested: !!body.interested, interest_count: n.rows[0].n });
  }

  // ---- admin ----
  if (!['create', 'update', 'set-archived'].includes(action)) return respondError(res, 400, 'Unknown action');
  if (!requireRole(req, res, ADMIN_ROLES)) return;

  if (action === 'create') {
    const chapterId = body.chapterId || null;
    if (chapterId === null) {
      if (user.role !== 'super_admin') return respondError(res, 403, 'Only a super admin can post a problem for every chapter');
    } else if (!canActOnChapter(user, chapterId)) {
      return respondError(res, 403, 'You can only post problems in your own chapter');
    }
    const { fields, error } = cleanFields(body, false);
    if (error) return respondError(res, 400, error);
    const r = await pool.query(
      `INSERT INTO problems (chapter_id, title, sector, description, affected, organisation, posted_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [chapterId, fields.title, fields.sector, fields.description, fields.affected, fields.organisation, user.id]
    );
    return respondSuccess(res, 201, { id: r.rows[0].id });
  }

  if (!UUID_RE.test(String(body.id || ''))) return respondError(res, 404, 'Problem not found');
  const found = await pool.query('SELECT id, chapter_id FROM problems WHERE id = $1', [body.id]);
  const problem = found.rows[0];
  if (!problem) return respondError(res, 404, 'Problem not found');
  const allowed = problem.chapter_id === null ? user.role === 'super_admin' : canActOnChapter(user, problem.chapter_id);
  if (!allowed) return respondError(res, 403, 'You can\'t manage this problem');

  if (action === 'set-archived') {
    await pool.query('UPDATE problems SET archived = $2, updated_at = NOW() WHERE id = $1', [problem.id, !!body.archived]);
    return respondSuccess(res, 200, { ok: true });
  }

  const { fields, error } = cleanFields(body, true);
  if (error) return respondError(res, 400, error);
  const keys = Object.keys(fields);
  if (!keys.length) return respondError(res, 400, 'Nothing to update');
  await pool.query(
    `UPDATE problems SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')}, updated_at = NOW() WHERE id = $1`,
    [problem.id, ...keys.map(k => fields[k])]
  );
  return respondSuccess(res, 200, { ok: true });
}

module.exports = { handle };
