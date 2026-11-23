// Picks library resources that relate to a week, from the week's title and each resource's title, description and
// category. A small word list ties startup words together (e.g. "validation" also finds "customer interviews"),
// so a week called "Solution and MVP" finds prototype and build videos. Pure and testable: no database in here.

const STOP = new Set(['and', 'the', 'a', 'an', 'of', 'to', 'for', 'in', 'on', 'with', 'your', 'you', 'how', 'what', 'is', 'are', 'week', 'founder', 'operator', 'basics', '101', 'first', 'new', 'from', 'by', 'why', 'it', 'at', 'as', 'or']);

// word -> related words (all lower case, single words)
const RELATED = {
  kickoff: ['startup', 'startups', 'welcome', 'intro', 'introduction', 'begin', 'start'],
  cobuilders: ['cofounder', 'cofounders', 'co-founder', 'co-founders', 'team', 'founders', 'partner', 'equity'],
  builders: ['cofounder', 'team', 'founders'],
  ideation: ['idea', 'ideas', 'startup', 'brainstorm', 'creative'],
  idea: ['ideas', 'ideation', 'startup', 'startups'],
  ideas: ['idea', 'ideation', 'startup', 'startups'],
  problem: ['problems', 'pain', 'need', 'needs', 'customer', 'customers', 'discovery'],
  validation: ['validate', 'validating', 'interviews', 'interview', 'customer', 'customers', 'talk', 'users', 'test', 'evidence', 'problem'],
  validating: ['validation', 'validate', 'interviews', 'customers', 'users'],
  talking: ['interviews', 'interview', 'users', 'customers', 'talk'],
  users: ['user', 'customers', 'customer', 'interviews', 'feedback'],
  solution: ['product', 'prototype', 'build', 'building', 'mvp', 'design'],
  mvp: ['prototype', 'build', 'building', 'product', 'launch', 'minimum', 'viable', 'version'],
  version: ['mvp', 'prototype', 'build', 'product', 'launch'],
  prototype: ['mvp', 'build', 'product', 'design'],
  market: ['markets', 'sizing', 'tam', 'competition', 'competitors', 'customers', 'segment'],
  sizing: ['market', 'tam', 'size', 'estimate'],
  customers: ['customer', 'sales', 'users', 'traction', 'growth', 'acquire', 'acquisition', 'sell', 'selling'],
  customer: ['customers', 'sales', 'users', 'traction', 'growth'],
  sales: ['sell', 'selling', 'customers', 'revenue', 'growth'],
  growth: ['traction', 'customers', 'scale', 'users', 'marketing'],
  business: ['model', 'revenue', 'pricing', 'monetize', 'monetization', 'profit'],
  model: ['business', 'revenue', 'pricing', 'monetize', 'monetization'],
  economics: ['unit', 'pricing', 'revenue', 'margin', 'margins', 'cost', 'costs', 'profit', 'cac', 'ltv', 'money'],
  unit: ['economics', 'pricing', 'margin', 'cost'],
  pricing: ['price', 'revenue', 'economics', 'margin', 'charge'],
  models: ['model', 'business', 'revenue'],
  fundraising: ['funding', 'investor', 'investors', 'raise', 'raising', 'capital', 'seed', 'vc', 'venture', 'safe', 'safes', 'equity', 'rounds', 'dilution', 'term', 'sheet'],
  raising: ['fundraising', 'raise', 'funding', 'investor', 'investors', 'seed', 'term', 'sheet', 'safe', 'safes', 'equity', 'dilution', 'rounds', 'money'],
  legal: ['law', 'incorporation', 'equity', 'terms', 'accounting', 'vesting', 'company', 'paperwork', 'term', 'sheet'],
  teardown: ['deck', 'feedback', 'pitch', 'review'],
  deck: ['pitch', 'slides', 'teardown'],
  live: ['teardown', 'feedback'],
  pitch: ['pitching', 'story', 'storytelling', 'deck', 'investor', 'investors', 'present', 'presenting'],
  pitching: ['pitch', 'story', 'storytelling', 'deck', 'investors', 'present'],
  storytelling: ['story', 'pitch', 'narrative', 'present'],
  investors: ['investor', 'funding', 'raise', 'seed', 'vc'],
  reading: ['read', 'understand', 'research', 'analysis'],
  grand: ['pitch', 'final', 'demo', 'present'],
};

const tok = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).map(w => w.replace(/^-+|-+$/g, '')).filter(w => w && !STOP.has(w));
const stem = (w) => w.replace(/(ing|ers|er|ed|es|s|e)$/, (m) => (w.length - m.length >= 3 ? '' : m));   // raise / raising / raises -> rais

// word set for a week: its own words (weight 3) and related words (weight 1.5)
function weekTerms(title) {
  const own = new Map(), rel = new Map();
  for (const w of tok(title)) {
    own.set(stem(w), 3);
    (RELATED[w] || []).forEach(r => { const k = stem(r); if (!own.has(k)) rel.set(k, 1.5); });
  }
  return { own, rel };
}

// score one resource {title, description, category, module_title} for a week
function score(terms, r) {
  const fields = [[tok(r.title), 1.6], [tok(r.category), 1.0], [tok(r.module_title), 0.8], [tok(r.description), 0.5]];
  let total = 0; const hits = new Set();
  for (const [words, mult] of fields) {
    const seen = new Set(words.map(stem));
    for (const [k, w] of terms.own) if (seen.has(k)) { total += w * mult; hits.add(k); }
    for (const [k, w] of terms.rel) if (seen.has(k)) { total += w * mult; hits.add(k); }
  }
  return { score: Math.round(total * 10) / 10, why: [...hits].slice(0, 4) };
}

// resources: [{id,title,description,category,module_title,...}]; returns the best few with a real match
function suggestFor(weekTitle, resources, { max = 4, min = 3.5, exclude = new Set() } = {}) {
  const terms = weekTerms(weekTitle);
  if (!terms.own.size && !terms.rel.size) return [];
  return resources.filter(r => !exclude.has(r.id)).map(r => ({ ...r, ...score(terms, r) }))
    .filter(r => r.score >= min).sort((a, b) => b.score - a.score || String(a.title).localeCompare(String(b.title))).slice(0, max);
}

module.exports = { suggestFor, weekTerms, score };
