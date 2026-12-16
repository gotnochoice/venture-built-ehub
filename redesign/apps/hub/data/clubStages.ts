// Which library modules (matched by title, lower case) go with each stage of the Club class: the same list the backend uses
// (backend/ehub/clubPath.js). The Club class shows one or two of them per module; Learn more shows them all.
export const STAGE_MODULES: Record<string, string[]> = {
  ideation: ['how startups work', 'finding a real problem', 'co-founder dynamics'],
  problem: ['problem validation'],
  solution: ['building a first prototype / mvp', 'competitive analysis & positioning'],
  validation: ['solution validation', 'getting your first customers'],
  market: ['market size & why now', 'business model & unit economics', 'basic growth & metrics', 'product-market fit', 'hiring & team building', 'startup legal basics (nigeria)'],
  pitching: ['pitching basics', 'fundraising in africa', 'common founder mistakes'],
}
export const STAGE_LABEL: Record<string, string> = {
  ideation: 'Ideation', problem: 'The problem', solution: 'The solution', validation: 'Validation', market: 'Market and basics', pitching: 'Pitching and storytelling',
}

// Which library modules (matched by title, lower case) go with each of the 9 Club class modules. The Club class shows one or
// two of them under each module as optional extras; Learn more shows them all (/learn?module=N).
export const MODULE_LIBRARY: Record<number, string[]> = {
  1: ['how startups work'],
  2: ['finding a real problem'],
  3: ['problem validation'],
  4: ['market size & why now', 'competitive analysis & positioning'],
  5: ['solution validation', 'building a first prototype / mvp'],
  6: ['getting your first customers', 'product-market fit', 'basic growth & metrics'],
  7: ['business model & unit economics', 'startup legal basics (nigeria)'],
  8: ['co-founder dynamics', 'hiring & team building'],
  9: ['pitching basics', 'fundraising in africa', 'common founder mistakes'],
}
