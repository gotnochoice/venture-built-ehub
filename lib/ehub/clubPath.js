// The Club learning path uses the library videos and readings as its learning materials. This says which library module
// (matched by title) belongs to which stage, and counts how many of them a member has marked as watched or read.
const { hasColumns } = require('./schemaCheck');

const STAGE_MODULES = {
  ideation: ['how startups work', 'finding a real problem', 'co-founder dynamics'],
  problem: ['problem validation'],
  solution: ['building a first prototype / mvp', 'competitive analysis & positioning'],
  validation: ['solution validation', 'getting your first customers'],
  market: ['market size & why now', 'business model & unit economics', 'basic growth & metrics', 'product-market fit', 'hiring & team building', 'startup legal basics (nigeria)'],
  pitching: ['pitching basics', 'fundraising in africa', 'common founder mistakes'],
};

// { stageKey: { total, done } } for the materials of each stage.
async function materialsByStage(pool, userId) {
  const out = {};
  Object.keys(STAGE_MODULES).forEach(k => { out[k] = { total: 0, done: 0 }; });
  try {
    const progress = await hasColumns(pool, 'resource_progress', ['user_id', 'resource_id']);
    const rows = (await pool.query(
      `SELECT lower(regexp_replace(trim(m.title), '\\s+', ' ', 'g')) AS module, COUNT(*)::int AS total
              ${progress ? ', COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM resource_progress p WHERE p.resource_id = r.id AND p.user_id = $1))::int AS done' : ', 0 AS done'}
         FROM resources r JOIN learn_modules m ON m.id = r.learn_module_id GROUP BY 1`, progress ? [userId] : [])).rows;
    const by = Object.fromEntries(rows.map(r => [r.module, r]));
    for (const [stage, mods] of Object.entries(STAGE_MODULES)) mods.forEach(k => { if (by[k]) { out[stage].total += by[k].total; out[stage].done += by[k].done; } });
  } catch (e) { /* the library is not set up: no materials */ }
  return out;
}

module.exports = { STAGE_MODULES, materialsByStage };
