// Picks library resources that fit a week of the programme. Pure and testable: no database in here.
//
// What it reads about a week: the week's title, and (when the team wrote one) a short "what this class covers" note.
// What it reads about a resource: its title, description, category and module.
//
// How it decides (a small search engine, not a guess):
//   1. Words are cleaned up ("co-builders", "co-founder" and "cofounder" are one idea; "raising" and "raise" match).
//   2. A small word list ties startup words together (so "validation" also finds "customer interviews").
//   3. Words that appear in half the library ("startup", "founders") count very little; rare, telling words
//      ("cofounder", "dilution", "SAFE") count a lot. This is what stops every week returning the same generic videos.
//   4. It picks one at a time, and once a topic is covered the next pick has to bring something NEW. A kickoff week about
//      fundamentals, equity and co-founders gets a spread (a start-a-startup lecture, a co-founder video, an equity one)
//      instead of five videos about ideas.
//   5. Very long videos are gently ranked below short ones of the same fit (prep should be watchable).

const STOP = new Set(['and', 'the', 'a', 'an', 'of', 'to', 'for', 'in', 'on', 'with', 'your', 'you', 'how', 'what', 'is', 'are', 'week', 'from', 'by', 'why', 'it', 'at', 'as', 'or', 'we', 'our', 'their', 'them', 'this', 'that', 'about', 'into', 'then', 'plus', 'some', 'up', 'out', 'when', 'where', 'who', 'its', 'be', 'can', 'will', 'new', 'one', 'first', 'two', 'class', 'session', 'covers', 'cover', 'minute', 'minutes', 'hour', 'talk', 'video', 'watch', 'lesson']);

// word -> related words (single lower-case words). Both directions are not needed: a week word pulls in its relatives.
const RELATED = {
  kickoff: ['startup', 'fundamentals', 'introduction', 'intro', 'begin', 'start'],
  fundamentals: ['startup', 'start', 'basics', 'introduction', 'begin', 'venture', 'building'],
  ecosystem: ['startup', 'investors', 'venture', 'capital', 'accelerator', 'africa', 'african', 'nigeria', 'nigerian', 'combinator'],
  africa: ['african', 'nigeria', 'nigerian'],
  african: ['africa', 'nigeria', 'nigerian'],
  nigeria: ['nigerian', 'africa', 'african'],
  capital: ['venture', 'investors', 'fund', 'vc'],
  venture: ['startup', 'building', 'venture', 'founders'],
  cofounder: ['cofounders', 'founding', 'team', 'equity', 'partner', 'conflict'],
  cobuilder: ['cofounder', 'cofounders', 'team', 'partner'],
  team: ['cofounder', 'hiring', 'employees'],
  vcs: ['investor', 'investors', 'venture', 'capital', 'fund'],
  vc: ['investor', 'investors', 'venture', 'capital', 'fund'],
  angels: ['angel', 'investor', 'investors'],
  accelerators: ['accelerator', 'combinator', 'incubator', 'program'],
  equity: ['shares', 'dilution', 'ownership', 'vesting', 'cap'],
  dilution: ['equity', 'ownership', 'shares', 'raise'],
  ideation: ['idea', 'ideas', 'startup', 'brainstorm'],
  idea: ['ideas', 'ideation', 'startup', 'evaluate'],
  ideas: ['idea', 'ideation', 'startup', 'evaluate'],
  problem: ['problems', 'pain', 'need', 'customer', 'discovery'],
  breakdown: ['problem', 'causes', 'analysis'],
  validation: ['validate', 'validating', 'interviews', 'interview', 'customer', 'users', 'test', 'evidence', 'problem'],
  validating: ['validation', 'validate', 'interviews', 'customers', 'users'],
  interviews: ['interview', 'users', 'customers', 'talk'],
  users: ['user', 'customers', 'interviews', 'feedback'],
  solution: ['product', 'prototype', 'build', 'mvp', 'design'],
  mvp: ['prototype', 'build', 'product', 'launch', 'minimum', 'viable'],
  version: ['mvp', 'prototype', 'build', 'product', 'launch'],
  prototype: ['mvp', 'build', 'product', 'design'],
  market: ['markets', 'sizing', 'tam', 'competition', 'competitors', 'segment'],
  sizing: ['market', 'tam', 'size', 'estimate'],
  tam: ['market', 'size', 'sam', 'som'],
  competition: ['competitors', 'competitive', 'positioning', 'differentiation'],
  differentiation: ['positioning', 'competition', 'different', 'stand'],
  customers: ['customer', 'sales', 'users', 'traction', 'acquire', 'sell'],
  customer: ['customers', 'sales', 'users', 'traction'],
  sales: ['sell', 'selling', 'customers', 'revenue'],
  marketing: ['growth', 'channels', 'distribution', 'customers'],
  distribution: ['channels', 'growth', 'marketing', 'customers'],
  growth: ['traction', 'customers', 'scale', 'channels'],
  traction: ['growth', 'customers', 'metrics', 'progress'],
  metrics: ['numbers', 'growth', 'retention', 'traction'],
  business: ['model', 'revenue', 'pricing', 'monetize'],
  model: ['business', 'revenue', 'pricing', 'monetize'],
  pmf: ['product', 'market', 'fit'],
  economics: ['unit', 'pricing', 'revenue', 'margin', 'cost', 'profit', 'cac', 'ltv'],
  unit: ['economics', 'pricing', 'margin', 'cost'],
  pricing: ['price', 'revenue', 'economics', 'margin'],
  financial: ['finances', 'model', 'burn', 'runway', 'revenue', 'forecast'],
  modelling: ['model', 'financial', 'forecast'],
  moat: ['defensibility', 'advantage', 'competition', 'network'],
  fundraising: ['funding', 'investor', 'investors', 'raise', 'raising', 'capital', 'seed', 'safe', 'safes', 'equity', 'rounds', 'dilution', 'term', 'sheet'],
  raise: ['fundraising', 'funding', 'investor', 'investors', 'seed', 'term', 'sheet', 'safe', 'equity', 'dilution', 'rounds'],
  safes: ['safe', 'convertible', 'notes', 'valuation', 'cap', 'equity'],
  legal: ['law', 'incorporation', 'equity', 'terms', 'accounting', 'vesting', 'company', 'paperwork'],
  incorporation: ['company', 'legal', 'registration', 'cac'],
  investors: ['investor', 'funding', 'raise', 'seed', 'vc'],
  pitch: ['pitching', 'story', 'storytelling', 'deck', 'investor', 'present', 'presenting'],
  pitching: ['pitch', 'story', 'storytelling', 'deck', 'investors', 'present'],
  storytelling: ['story', 'pitch', 'narrative', 'present'],
  teardown: ['deck', 'feedback', 'pitch', 'review'],
  deck: ['pitch', 'slides', 'teardown'],
  rehearsal: ['pitch', 'practice', 'delivery'],
  selection: ['pitch', 'investors', 'panel'],
};

// "co-founder", "co founder", "cofounders", "co-builders" -> one word each, before splitting.
const clean = (s) => String(s || '').toLowerCase()
  .replace(/\bco[\s-]?found(er|ers|ing)\b/g, ' cofounder ')
  .replace(/\bco[\s-]?build(er|ers|ing)?\b/g, ' cobuilder ')
  .replace(/\bvcs\b/g, ' vc ')
  .replace(/[^a-z0-9\s]/g, ' ');
const stem = (w) => w.replace(/(ing|ers|er|ed|es|s|e)$/, (m) => (w.length - m.length >= 3 ? '' : m));   // raise / raising / raises -> rais
const words = (s) => clean(s).split(/\s+/).filter(w => w && w.length > 1 && !/^\d+$/.test(w) && !STOP.has(w));

const FIELD_WEIGHT = { title: 1.0, category: 0.7, module: 0.6, description: 0.5 };

// How long a resource says it is (descriptions often end "... 12 minutes." or "about an hour"). null when unknown.
function minutesOf(r) {
  const t = String((r.description || '') + ' ' + (r.title || '')).toLowerCase();
  let m = t.match(/(\d+)\s*(?:-|to)?\s*(\d+)?\s*min/);
  if (m) return Number(m[2] || m[1]);
  if (/\ban hour\b|\babout an hour\b|\b1 hour\b/.test(t)) return 60;
  return null;
}
const lengthFactor = (r) => { const m = minutesOf(r); if (m == null) return 1; if (m <= 25) return 1.05; if (m <= 45) return 1; if (m <= 70) return 0.9; return 0.8; };

// What the library looks like as a whole: how common each word is.
function buildIndex(resources) {
  const docs = resources.map(r => {
    const fields = { title: new Set(words(r.title).map(stem)), category: new Set(words(r.category).map(stem)), module: new Set(words(r.module_title).map(stem)), description: new Set(words(r.description).map(stem)) };
    const all = new Set([...fields.title, ...fields.category, ...fields.module, ...fields.description]);
    return { r, fields, all };
  });
  const df = new Map();
  docs.forEach(d => d.all.forEach(t => df.set(t, (df.get(t) || 0) + 1)));
  const N = Math.max(docs.length, 1);
  // Rare words count a lot, words in nearly everything count little (floor 0.25, so they still help a little).
  const idf = (t) => Math.max(0.25, Math.log((N + 1) / ((df.get(t) || 0) + 0.5)));
  return { docs, idf, N };
}

// The week as weighted word-stems: its title words (3), its "covers" note (2), and related words (1).
function weekTerms(title, focus) {
  const q = new Map(); const put = (t, w) => { if (!q.has(t) || q.get(t) < w) q.set(t, w); };
  const own = [...words(title)], note = [...words(focus)];
  own.forEach(w => put(stem(w), 3)); note.forEach(w => put(stem(w), 2.5));
  [...own, ...note].forEach(w => (RELATED[w] || []).forEach(rw => put(stem(rw), 1)));
  return q;
}

// How well one resource fits, and which words matched. covered: stems already satisfied by earlier picks (they count less).
function scoreDoc(q, d, idf, covered = new Map()) {
  let total = 0; const hits = [];
  for (const [t, w] of q) {
    let fw = 0; for (const f of Object.keys(FIELD_WEIGHT)) if (d.fields[f].has(t) && FIELD_WEIGHT[f] > fw) fw = FIELD_WEIGHT[f];
    if (!fw) continue;
    const seen = covered.get(t) || 0;
    total += w * idf(t) * fw * Math.pow(0.3, seen);
    hits.push(t);
  }
  return { score: total * lengthFactor(d.r), hits };
}

const round = (n) => Math.round(n * 10) / 10;

// The best few resources for a week (title + optional "covers" note). Each pick must add something the earlier ones did not.
function suggestFor(weekTitle, resources, { max = 4, min = 2.5, exclude = new Set(), focus = '' } = {}) {
  const q = weekTerms(weekTitle, focus);
  if (!q.size || !resources.length) return [];
  const { docs, idf } = buildIndex(resources);
  const pool = docs.filter(d => !exclude.has(d.r.id));
  const covered = new Map(); const out = [];
  let top = 0;
  while (out.length < max && pool.length) {
    let best = null;
    for (const d of pool) { if (out.includes(d.pick)) continue; const s = scoreDoc(q, d, idf, covered); if (!best || s.score > best.s.score) best = { d, s }; }
    if (!best || best.s.score < min || (top && best.s.score < top * 0.3)) break;
    if (!top) top = best.s.score;
    out.push({ ...best.d.r, score: round(best.s.score), why: best.s.hits.slice(0, 4) });
    best.s.hits.forEach(t => covered.set(t, (covered.get(t) || 0) + 1));
    pool.splice(pool.indexOf(best.d), 1);
  }
  return out;
}

// Which week of the plan each resource fits best (for the admin drop-down order). weeks: [{ n, title, focus }].
function fitWeeks(weeks, resources, { min = 2.5 } = {}) {
  const { docs, idf } = buildIndex(resources);
  const qs = weeks.map(w => ({ n: w.n, q: weekTerms(w.title, w.focus) }));
  const out = new Map();
  for (const d of docs) {
    let best = null;
    for (const w of qs) { const s = scoreDoc(w.q, d, idf).score; if (s >= min && (!best || s > best.fit)) best = { week: w.n, fit: round(s) }; }
    out.set(d.r.id, best || { week: null, fit: 0 });
  }
  return out;
}

// What each class covers, in plain words (from the timetable and the programme plan). Matched on the week's title, so it
// keeps working when a week is renamed a little. Gives the search more to go on than a title alone.
const FOCUS = [
  [/kickoff|fundamentals/i, 'what a startup is and how startups work, what founders and a CEO do, finding a co-founder and choosing co-founders, the startup ecosystem, venture capital VCs angel investors accelerators incubators, how investors think, funding stages, African and Nigerian startup ecosystem'],
  [/problem breakdown|problem.*validation/i, 'finding a real problem, customer discovery interviews, validating the problem with evidence'],
  [/solution validation|mvp/i, 'turning the problem into a solution, building a minimum viable product, testing it with users'],
  [/version one|validating the problem/i, 'customer interviews, validating the problem, building a first version'],
  [/market sizing|competition/i, 'market size, competitors, positioning and differentiation'],
  [/business model|pmf/i, 'business model, product market fit, getting the first customers, pricing'],
  [/unit economics/i, 'unit economics, pricing, margins, financial model, revenue and costs'],
  [/moat|read a market/i, 'defensibility, competitive advantage, how investors judge a market'],
  [/fundraising|safes/i, 'raising money, SAFEs, valuation caps, cap tables, term sheets, dilution'],
  [/when to raise|legal/i, 'when to raise, seed rounds, legal basics, incorporation, vesting and equity'],
  [/traction/i, 'traction, growth, customers, metrics, showing progress'],
  [/storytelling|pitch prep|teardown/i, 'pitch deck, storytelling, presenting to investors, demo day'],
];
const focusFor = (title) => FOCUS.filter(([re]) => re.test(String(title || ''))).map(f => f[1]).join(', ');   // a week that joins two classes gets both

module.exports = { suggestFor, fitWeeks, weekTerms, buildIndex, minutesOf, focusFor };
