// Week titles, dates and week-1 prep/assignment are from the live Hub (cohort 2026/27).
// Prep, session and assignment details for weeks 2-12 are placeholders until the team supplies them.
export interface PrepItem { kind: 'video' | 'read'; title: string; length: string }
export interface Week {
  n: number; title: string; date: string; kind?: 'Masterclass' | 'Grand Pitch'
  summary: string; prep: PrepItem[]; session: { format: string; place: string; time: string; outline: string[] }
  assignment: { title: string; brief: string; due: string }
}

const v = (title: string, length: string): PrepItem => ({ kind: 'video', title, length })
const r = (title: string, length: string): PrepItem => ({ kind: 'read', title, length })

export const weeks: Week[] = [
  { n: 1, title: 'Kickoff: fundamentals, team and co-builders', date: 'Nov 27', kind: 'Masterclass',
    summary: 'How startups actually work, what the next twelve weeks ask of you, and how to find people to build with.',
    prep: [v('Startup Accelerators vs Incubators', '9 min'), v('Angel Investors vs Venture Capitalists', '11 min'), v('What do venture capitalists actually do?', '8 min'), v('Why Investors Are Piling into African Startups', '14 min'), v('Should Your Startup Bootstrap or Raise Venture Capital?', '10 min'), v("The Student's Guide To Becoming A Successful Startup Founder", '16 min')],
    session: { format: 'In person', place: 'Opolo Hub', time: '4:00 PM', outline: ['What a venture-backed company is', 'The cohort roadmap', 'Finding co-builders in the room'] },
    assignment: { title: 'Founder fit sheet', brief: 'Fill in the founder fit sheet: what you are good at, what you need, and the hours you can give each week. Then draft a founder agreement with anyone you are building with.', due: 'Dec 3' } },
  { n: 2, title: 'Problem breakdown and validation', date: 'Dec 4',
    summary: 'Pick a problem worth years of your life and prove other people have it too.',
    prep: [v('How to find a real problem', '12 min'), r('The Mom Test, chapter 1', '20 min')],
    session: { format: 'In person', place: 'Opolo Hub', time: '4:00 PM', outline: ['Problem statements', 'Interview scripts', 'Reading the signal'] },
    assignment: { title: 'Ten problem interviews', brief: 'Talk to ten people who have the problem. Log what they said, not what you hoped they would say.', due: 'Dec 10' } },
  { n: 3, title: 'Solution validation and MVP', date: 'Dec 11',
    summary: 'The smallest thing you can put in front of a user this week.',
    prep: [v('What an MVP is (and is not)', '9 min'), r('Prototype with no code', '12 min')],
    session: { format: 'In person', place: 'Opolo Hub', time: '4:00 PM', outline: ['Scoping the first version', 'No-code builds', 'Testing with five users'] },
    assignment: { title: 'First prototype', brief: 'Ship a clickable prototype or a concierge version and test it with five people from your interviews.', due: 'Dec 17' } },
  { n: 4, title: 'Market sizing, competition and business model', date: 'Dec 18',
    summary: 'How big this can get, who else is trying, and how you make money.',
    prep: [v('TAM, SAM, SOM in plain words', '10 min'), r('Competitive positioning', '15 min')],
    session: { format: 'Online', place: 'Google Meet', time: '6:00 PM', outline: ['Bottom-up sizing', 'Competitor maps', 'Business model canvas'] },
    assignment: { title: 'Market one-pager', brief: 'One page: your market size worked bottom-up, three competitors and why you win, and how money comes in.', due: 'Dec 21' } },
  { n: 5, title: 'Unit economics and financial modelling', date: 'Dec 22',
    summary: 'What one customer costs you, what they are worth, and when the money runs out.',
    prep: [v('CAC and LTV explained', '12 min'), r('A first financial model', '18 min')],
    session: { format: 'Online', place: 'Google Meet', time: '6:00 PM', outline: ['Contribution margin', 'CAC payback', 'A 12-month model'] },
    assignment: { title: 'First model', brief: 'Build a 12-month model from the template. Every number needs a reason next to it.', due: 'Jan 8' } },
  { n: 6, title: 'Unit economics: an investor reviews your models', date: 'Jan 9', kind: 'Masterclass',
    summary: 'A working investor takes your models apart, live.',
    prep: [r('How investors read a model', '10 min')],
    session: { format: 'In person', place: 'Opolo Hub', time: '4:00 PM', outline: ['Live model reviews', 'Common red flags', 'Q&A'] },
    assignment: { title: 'Revised model', brief: 'Fix what the review found and write three lines on what changed.', due: 'Jan 15' } },
  { n: 7, title: "What's your moat? How investors read a market", date: 'Jan 16',
    summary: 'Why you, why now, and what stops the next team copying you.',
    prep: [v('Seven kinds of moat', '13 min')],
    session: { format: 'In person', place: 'Opolo Hub', time: '4:00 PM', outline: ['Defensibility', 'Why now', 'Market timing'] },
    assignment: { title: 'Why now, why us', brief: 'Write the "why now" and "why us" slides in one sentence each.', due: 'Jan 21' } },
  { n: 8, title: 'Fundraising 101: SAFEs, caps, cap tables, and when to raise', date: 'Jan 22',
    summary: 'The instruments, the maths, and the honest answer to "should we raise?"',
    prep: [v('How a SAFE works', '11 min'), r('Reading a cap table', '14 min')],
    session: { format: 'Online', place: 'Google Meet', time: '6:00 PM', outline: ['SAFEs and caps', 'Dilution', 'When not to raise'] },
    assignment: { title: 'Cap table', brief: 'Build your cap table today and after a pre-seed round at your target valuation.', due: 'Jan 29' } },
  { n: 9, title: 'Traction week: founders show their progress', date: 'Jan 30',
    summary: 'Every team shows numbers from the last eight weeks.',
    prep: [r('Metrics that matter early', '9 min')],
    session: { format: 'In person', place: 'Opolo Hub', time: '4:00 PM', outline: ['Three-minute updates', 'Peer feedback'] },
    assignment: { title: 'Traction update', brief: 'Post your one number that matters and how it moved since week 2.', due: 'Feb 5' } },
  { n: 10, title: 'Storytelling and pitch prep: live deck teardown', date: 'Feb 6', kind: 'Masterclass',
    summary: 'Decks taken apart slide by slide in front of the cohort.',
    prep: [v('The ten-slide deck', '12 min')],
    session: { format: 'In person', place: 'Opolo Hub', time: '4:00 PM', outline: ['Story arc', 'Live teardown', 'Delivery'] },
    assignment: { title: 'Deck v1', brief: 'Upload your ten-slide deck as a PDF.', due: 'Feb 12' } },
  { n: 11, title: 'Selection: best 10 pitch to a panel of 4 investors and 1 founder', date: 'Feb 13',
    summary: 'The ten strongest teams pitch to a panel for a place at the summit.',
    prep: [r('Handling investor questions', '8 min')],
    session: { format: 'In person', place: 'Opolo Hub', time: '3:00 PM', outline: ['Five-minute pitches', 'Panel Q&A', 'Selection'] },
    assignment: { title: 'Deck v2', brief: 'Final deck with the panel feedback folded in.', due: 'Feb 18' } },
  { n: 12, title: 'Rehearsal and the Grand Pitch, Venture Built Summit', date: 'Feb 19', kind: 'Grand Pitch',
    summary: 'Rehearsal in the morning, the Grand Pitch on stage in the afternoon.',
    prep: [],
    session: { format: 'In person', place: 'Venture Built Summit', time: '10:00 AM', outline: ['Rehearsal', 'Grand Pitch', 'Awards'] },
    assignment: { title: 'Show up ready', brief: 'Bring your deck on a USB stick and arrive by 9:30.', due: 'Feb 19' } },
]
