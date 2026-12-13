import { weeks } from './curriculum'

export interface HubEvent { id: string; week?: number; title: string; audience: 'Cohort only' | 'Open to everyone'; date: string; day: string; month: string; time: string; place: string; past?: boolean }

const split = (d: string) => { const [m, day] = d.split(' '); return { month: m, day } }

export const events: HubEvent[] = [
  ...weeks.map(w => ({ id: `w${w.n}`, week: w.n, title: w.title, audience: 'Cohort only' as const, date: w.date, ...split(w.date), time: w.session.time, place: w.session.place, past: w.n === 1 })),
  { id: 'open-1', title: 'Office hours: ask a founder anything', audience: 'Open to everyone', date: 'Dec 13', ...split('Dec 13'), time: '5:00 PM', place: 'Online' },
  { id: 'open-2', title: 'Build night: ship something before midnight', audience: 'Open to everyone', date: 'Dec 20', ...split('Dec 20'), time: '6:00 PM', place: 'Opolo Hub' },
  { id: 'open-0', title: 'Info session: what Venture Built is', audience: 'Open to everyone', date: 'Nov 20', ...split('Nov 20'), time: '5:00 PM', place: 'Online', past: true },
]
