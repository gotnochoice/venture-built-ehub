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
