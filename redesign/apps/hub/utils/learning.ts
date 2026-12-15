// Learn → Prove → Get rewarded: levels, the placement check, optional extras and points.
export type Level = 'beginner' | 'intermediate' | 'expert'
export const LEVELS: Level[] = ['beginner', 'intermediate', 'expert']
export const LEVEL_LABEL: Record<Level, string> = { beginner: 'Beginner', intermediate: 'Intermediate', expert: 'Expert' }
export const LEVEL_TONE: Record<Level, string> = { beginner: 'bg-mint', intermediate: 'bg-sky', expert: 'bg-sand' }
export const PASS = 4 // of 5

export interface PlacementQ { text: string; options: string[]; correct: number }
export const PLACEMENT: Record<Level, PlacementQ[]> = {
  beginner: [
    { text: 'What is the best first step to test a startup idea?', options: ['Build the full app', 'Talk to people who have the problem', 'Register the company', 'Raise money'], correct: 1 },
    { text: 'An MVP is…', options: ['The first full release', 'The smallest version that tests your main assumption', 'A plan for investors', 'A logo and a landing page'], correct: 1 },
    { text: 'Which shows a problem is worth solving?', options: ['Your friends like the idea', 'People already spend time or money working around it', 'Nobody else is doing it', 'It would be fun to build'], correct: 1 },
    { text: 'Profit is…', options: ['Revenue minus costs', 'All the money customers pay', 'Money raised from investors', 'Cash in the bank'], correct: 0 },
    { text: 'Who is your customer?', options: ['Anyone who might like it', 'The person or business who pays', 'Your investors', 'Your team'], correct: 1 },
  ],
  intermediate: [
    { text: 'CAC stands for…', options: ['Customer acquisition cost', 'Cash after costs', 'Company asset capital', 'Customer annual contract'], correct: 0 },
    { text: 'A commonly healthy LTV:CAC ratio is about…', options: ['1:1', '3:1', '1:3', '10:1 or nothing'], correct: 1 },
    { text: 'Churn is…', options: ['New users each month', 'The share of customers who stop using or paying', 'Your monthly costs', 'Traffic from ads'], correct: 1 },
    { text: 'In TAM / SAM / SOM, SOM is…', options: ['Everyone who could ever buy', 'The part you can serve', 'The share you can realistically win soon', 'Your competitors’ market'], correct: 2 },
    { text: 'Which interview question gets the most honest answer?', options: ['Would you use my app?', 'How much would you pay for this?', 'Tell me about the last time you had this problem', 'Do you like this idea?'], correct: 2 },
  ],
  expert: [
    { text: 'A $500k post-money SAFE at a $5M cap owns about…', options: ['5%', '10%', '9.1%', '20%'], correct: 1 },
    { text: 'You burn $20k a month and have $240k. Runway is…', options: ['6 months', '12 months', '24 months', '20 months'], correct: 1 },
    { text: 'Contribution margin is…', options: ['Revenue minus fixed costs', 'Revenue minus variable costs per unit', 'Gross revenue', 'Net profit after tax'], correct: 1 },
    { text: 'A 1x non-participating preference means investors get…', options: ['Their money back and their share', 'The higher of their money back or their share', 'Twice their money', 'Only their share'], correct: 1 },
    { text: 'A cohort retention curve that flattens out suggests…', options: ['You should stop marketing', 'A core of users keeps getting value', 'Churn is rising', 'Pricing is too low'], correct: 1 },
  ],
}
/** Pass at your chosen level, or you are placed one level down (Beginner stays Beginner). */
export const placeFrom = (chosen: Level, score: number): Level => score >= PASS ? chosen : LEVELS[Math.max(0, LEVELS.indexOf(chosen) - 1)]
/** Where a level starts in the track: Beginner at the start, Intermediate a third in, Expert two thirds in. */
export const startIndex = (level: Level | undefined, modules: number) => !level || level === 'beginner' ? 0 : Math.floor(modules * (level === 'intermediate' ? 1 / 3 : 2 / 3))

/** Extras are marked in their title or description ("Deep dive:", "Optional", "Bonus"). They never block a module. */
export const isOptional = (r: { title?: string; description?: string | null }) => /\b(optional|deep dive|dive deeper|go deeper|bonus|extra)\b/i.test(`${r.title} ${r.description ?? ''}`)

export const POINTS = { lesson: 2, extra: 1, module: 10, track: 50, level: 15 }

const YT_ID = new RegExp('(?:youtu\\.be/|[?&]v=|embed/|shorts/)([\\w-]{11})')
export function ytId(url?: string | null) { return url?.match(YT_ID)?.[1] ?? null }
