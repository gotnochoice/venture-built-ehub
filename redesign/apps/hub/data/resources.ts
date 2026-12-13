// Module names and counts from the live Hub resource library. Founder tests are well-known public frameworks.
export interface Module { slug: string; title: string; count: number; stage: string }

export const stages = ['Start here', 'The problem', 'The solution', 'The business', 'Team & company', 'Pitch & raise', 'More'] as const

export const modules: Module[] = [
  { slug: 'how-startups-work', title: 'How Startups Work', count: 17, stage: 'Start here' },
  { slug: 'finding-a-real-problem', title: 'Finding a Real Problem', count: 9, stage: 'The problem' },
  { slug: 'problem-validation', title: 'Problem Validation', count: 10, stage: 'The problem' },
  { slug: 'market-size', title: 'Market Size & Why Now', count: 7, stage: 'The problem' },
  { slug: 'competitive-analysis', title: 'Competitive Analysis & Positioning', count: 9, stage: 'The problem' },
  { slug: 'solution-validation', title: 'Solution Validation', count: 5, stage: 'The solution' },
  { slug: 'first-prototype', title: 'Building a First Prototype/MVP', count: 4, stage: 'The solution' },
  { slug: 'first-customers', title: 'Getting Your First Customers', count: 4, stage: 'The solution' },
  { slug: 'product-market-fit', title: 'Product-Market Fit', count: 3, stage: 'The solution' },
  { slug: 'business-model', title: 'Business Model & Unit Economics', count: 8, stage: 'The business' },
  { slug: 'hiring', title: 'Hiring & Team Building', count: 3, stage: 'Team & company' },
  { slug: 'legal-basics', title: 'Startup Legal Basics (Nigeria)', count: 8, stage: 'Team & company' },
  { slug: 'pitching-basics', title: 'Pitching Basics', count: 8, stage: 'Pitch & raise' },
  { slug: 'fundraising-africa', title: 'Fundraising in Africa', count: 13, stage: 'Pitch & raise' },
  { slug: 'founder-mistakes', title: 'Common Founder Mistakes', count: 5, stage: 'More' },
  { slug: 'library', title: 'Also in the library', count: 12, stage: 'More' },
]

export const libraryCounts = { all: 125, videos: 98, materials: 27, tests: 18 }

export interface FounderTest { name: string; by?: string; question: string; how: string; pass: string }
export const founderTests: FounderTest[] = [
  { name: 'Hair-on-Fire', by: 'Y Combinator', question: 'Is this a problem people are desperate to solve right now?',
    how: 'Ask ten target users what they do today about it. Count how many have hacked together their own fix or pay for a bad one.',
    pass: 'Most of them already spend time or money on a workaround and ask when they can try yours.' },
  { name: 'Painkiller vs Vitamin', question: 'Would people notice, and mind, if your product disappeared tomorrow?',
    how: 'Describe the product, then ask what they would do if it went away. Listen for loss, not politeness.',
    pass: 'They describe a real cost of losing it: time, money or stress, not "that would be a shame".' },
  { name: 'Toothbrush Test', by: 'Larry Page', question: 'Is it something people will use once or twice a day?',
    how: 'Map how often the problem happens in a normal week for one user.',
    pass: 'The problem comes back daily or near daily, so the habit can form.' },
  { name: 'The Mom Test', by: 'Rob Fitzpatrick', question: 'Are you hearing facts about their life or compliments about your idea?',
    how: 'Ask only about specific past behaviour: "When did this last happen? What did you do?" Never pitch.',
    pass: 'You leave with specifics, numbers and a commitment (a call, a pilot, a payment), not praise.' },
]
