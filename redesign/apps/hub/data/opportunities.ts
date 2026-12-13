// Programmes the live Hub lists. Descriptions are general; check each programme's site for current dates and terms.
export type OppTag = 'funding' | 'start-now' | 'have-product' | 'needs-partner'
export interface Opportunity { id: string; type: 'Competition' | 'Grant' | 'Accelerator' | 'Fellowship'; name: string; org: string; deadline: string; fit: string; get: string; details: string; place: string; href: string; tags: OppTag[] }

export const oppFilters: { value: 'all' | OppTag; label: string }[] = [
  { value: 'all', label: 'All' }, { value: 'funding', label: 'Funding' }, { value: 'start-now', label: 'Start now' },
  { value: 'have-product', label: 'Have a product' }, { value: 'needs-partner', label: 'Needs a partner' },
]

export const opportunities: Opportunity[] = [
  { id: 'imagine-cup', type: 'Competition', name: 'Imagine Cup 2027', org: 'Microsoft', deadline: 'See site', place: 'Global, online then finals',
    fit: 'Student teams building a tech product, ideally using AI.', get: 'Cash prizes, Azure credits and mentoring for the winners.',
    details: 'Teams of up to four students. Rounds run online before a world final.', href: 'https://imaginecup.microsoft.com', tags: ['funding', 'have-product'] },
  { id: 'tef', type: 'Grant', name: 'TEF Entrepreneurship Programme', org: 'Tony Elumelu Foundation', deadline: 'See site', place: 'Africa, online',
    fit: 'African founders with an idea or a business under five years old.', get: 'Training, mentoring and non-refundable seed capital.',
    details: 'Apply on TEFConnect. Selected founders go through online training before seed funding.', href: 'https://www.tonyelumelufoundation.org', tags: ['funding', 'start-now'] },
  { id: 'hult', type: 'Competition', name: 'Hult Prize 2027', org: 'Hult Prize Foundation', deadline: 'See site', place: 'Campus round, then global',
    fit: 'Student teams with a social enterprise idea.', get: 'A campus round, then a path to a global final and prize money.',
    details: 'Starts with an on-campus competition. Teams need at least one current student.', href: 'https://www.hultprize.org', tags: ['funding', 'start-now', 'needs-partner'] },
  { id: 'yc', type: 'Accelerator', name: 'Y Combinator', org: 'Y Combinator', deadline: 'Batches each season', place: 'San Francisco',
    fit: 'Teams with a product and early users, or a strong technical founder.', get: 'Investment, a three-month programme and the YC network.',
    details: 'Short online application and a one-minute founder video.', href: 'https://www.ycombinator.com/apply', tags: ['funding', 'have-product'] },
  { id: 'deel', type: 'Competition', name: 'The Pitch', org: 'Deel', deadline: 'See site', place: 'Online',
    fit: 'Early-stage founders ready to pitch.', get: 'Exposure to investors and feedback on your pitch.',
    details: 'Submit a short pitch. Shortlisted founders pitch live.', href: 'https://www.deel.com', tags: ['have-product'] },
  { id: 'gfse', type: 'Accelerator', name: 'Google for Startups Accelerator: Africa', org: 'Google', deadline: 'See site', place: 'Africa, hybrid',
    fit: 'Seed to Series A startups using technology.', get: 'Mentoring, Google Cloud credits and technical support. No equity taken.',
    details: 'Three-month programme run in cohorts.', href: 'https://startup.google.com', tags: ['have-product'] },
  { id: 'cofounder-match', type: 'Fellowship', name: 'Venture Built co-builder match', org: 'Venture Built', deadline: 'Rolling', place: 'Opolo Hub',
    fit: 'Anyone with an idea who needs a technical or business partner.', get: 'Warm intros to members with the skills you are missing.',
    details: 'Post on the Co-founders page and the team will make intros at the next session.', href: '/cofounders', tags: ['start-now', 'needs-partner'] },
]
