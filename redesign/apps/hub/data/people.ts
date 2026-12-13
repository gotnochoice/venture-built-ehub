// Invented sample people for the redesign. No real member data.
export interface Member { id: string; name: string; initials: string; pathway: 'Builder' | 'Co-builder' | 'Explorer'; dept: string; level: string; building?: string; needs?: string; tags: string[]; openToCobuild: boolean; bio: string; points: number; streak: number; hue: string }

const hues = ['bg-brand', 'bg-sand', 'bg-coral', 'bg-sky', 'bg-lime', 'bg-sage', 'bg-steel', 'bg-mint']
const raw: [string, Member['pathway'], string, string, string | undefined, string | undefined, string[], boolean, number][] = [
  ['Tomi Adeyemi-Lawal', 'Builder', 'Computer Science', '300L', 'Campus laundry pickup', 'Designer', ['Logistics', 'Mobile'], true, 1840],
  ['Ifeoluwa Bankole', 'Co-builder', 'Economics', '400L', undefined, undefined, ['Fintech', 'Research'], true, 1620],
  ['Chidera Okonkwo', 'Builder', 'Agric Economics', '500L', 'Cold storage for tomato farmers', 'Engineer', ['Agriculture', 'Hardware'], true, 1575],
  ['Musa Garba', 'Explorer', 'Electrical Engineering', '200L', undefined, undefined, ['Energy', 'IoT'], false, 980],
  ['Amaka Eze', 'Builder', 'Pharmacy', '400L', 'Drug-price lookup for patients', 'Developer', ['Healthcare'], true, 1490],
  ['Seun Afolabi', 'Co-builder', 'Software Engineering', '300L', undefined, undefined, ['Web', 'AI'], true, 1410],
  ['Zainab Bello', 'Builder', 'Education', '300L', 'Past-question app for JAMB', 'Marketer', ['Education', 'Mobile'], true, 1300],
  ['Kunle Oyelaran', 'Explorer', 'Law', '500L', undefined, undefined, ['Legal', 'Policy'], false, 860],
  ['Ngozi Umeh', 'Co-builder', 'Fine Arts', '300L', undefined, undefined, ['Design', 'Brand'], true, 1220],
  ['David Ajayi', 'Builder', 'Mechanical Engineering', '400L', 'Solar kiosks for market traders', 'Finance lead', ['Energy', 'Hardware'], true, 1180],
  ['Halima Yusuf', 'Explorer', 'Microbiology', '200L', undefined, undefined, ['Healthcare'], false, 720],
  ['Ebuka Nwosu', 'Co-builder', 'Accounting', '400L', undefined, undefined, ['Fintech', 'Finance'], true, 1050],
]

export const members: Member[] = raw.map(([name, pathway, dept, level, building, needs, tags, open, points], i) => ({
  id: `m${i + 1}`, name, initials: name.split(' ').map(s => s[0]).slice(0, 2).join(''), pathway, dept, level, building, needs, tags,
  openToCobuild: open, points, streak: Math.max(1, 12 - i), hue: hues[i % hues.length],
  bio: building ? `Building ${building.toLowerCase()}. Looking for a ${needs?.toLowerCase()} who wants to ship before the Grand Pitch.` : `Studying ${dept}. Happy to join a team that needs ${tags[0].toLowerCase()} help.`,
}))

// The signed-in member shown in the shell (sample account).
export const me = { name: 'Sample Member', initials: 'SM', email: 'member@example.com', pathway: 'Builder', cohort: 'Cohort 2026/27',
  venture: { name: 'Stall', pitch: 'Pre-orders and stock tracking for campus food vendors.', stage: 'Idea locked in' }, profile: 72 }

export const rooms = [
  { id: 'introductions', name: 'Introductions', blurb: 'Say who you are and what you want to build.' },
  { id: 'cobuilder', name: 'Find a co-builder', blurb: 'Post the skills you need.' },
  { id: 'help', name: 'Ask for help', blurb: 'Stuck? Someone here has been there.' },
  { id: 'general', name: 'General', blurb: 'Everything else.' },
]

export interface ChatMsg { id: string; room: string; from: string; text: string; time: string }
export const seedChat: ChatMsg[] = [
  { id: 'c1', room: 'introductions', from: 'm2', text: 'Hi all, Ifeoluwa, Economics 400L. I like spreadsheets more than is healthy. Happy to help anyone with their model in week 5.', time: '09:12' },
  { id: 'c2', room: 'introductions', from: 'm7', text: 'Zainab here. Building a past-question app. If you wrote JAMB in the last two years I want to interview you!', time: '09:40' },
  { id: 'c3', room: 'introductions', from: 'm6', text: 'Seun, backend dev. Open to co-build on anything with real users.', time: '10:05' },
  { id: 'c4', room: 'cobuilder', from: 'm1', text: 'Looking for a designer for a laundry pickup app. We have 40 pre-orders from two hostels.', time: '11:20' },
  { id: 'c5', room: 'cobuilder', from: 'm9', text: '@Tomi I can help, DM me.', time: '11:34' },
  { id: 'c6', room: 'help', from: 'm5', text: 'How do people size a market when there is no public data for Nigeria?', time: '13:02' },
  { id: 'c7', room: 'help', from: 'm2', text: 'Go bottom-up: number of buyers you can reach × how often they buy × price. Show your sources for each.', time: '13:15' },
  { id: 'c8', room: 'general', from: 'm10', text: 'Anyone going to build night on the 20th?', time: '15:48' },
]

export interface Thread { id: string; with: string; msgs: { me: boolean; text: string; time: string }[] }
export const seedThreads: Thread[] = [
  { id: 't1', with: 'm6', msgs: [{ me: false, text: 'Saw your post about Stall. Do you have a backend yet?', time: 'Yesterday' }, { me: true, text: 'Not yet, just a Google Form. Want to look at it this week?', time: 'Yesterday' }, { me: false, text: 'Sure, Thursday after the session works.', time: '08:41' }] },
  { id: 't2', with: 'm2', msgs: [{ me: true, text: 'Thanks for the model template!', time: 'Mon' }, { me: false, text: 'Anytime. Send it over when the numbers are in.', time: 'Mon' }] },
  { id: 't3', with: 'm9', msgs: [{ me: false, text: 'Logo drafts are in the drive.', time: 'Sun' }] },
]

export const announcements = [
  { id: 'a1', kind: 'New session', title: 'Week 2: Problem breakdown and validation', body: 'Thursday 4:00 PM at Opolo Hub. Bring three problems you have seen this week.', cta: { label: 'RSVP', to: '/events' }, when: '2h ago' },
  { id: 'a2', kind: 'New assignment', title: 'Founder fit sheet is due Dec 3', body: 'Fill in the sheet and draft your founder agreement. Hand both in on the Curriculum page.', cta: { label: 'Open assignment', to: '/curriculum' }, when: 'Yesterday' },
  { id: 'a3', kind: 'Co-builders wanted', title: '4 teams are looking for designers', body: 'Laundry pickup, past questions, solar kiosks and drug prices all need design help.', cta: { label: 'See requests', to: '/cofounders' }, when: '2 days ago' },
  { id: 'a4', kind: 'Poll', title: 'Cohort T-shirts: what size are you?', body: '', poll: ['S', 'M', 'L', 'XL', 'XXL'], when: '3 days ago' },
]
