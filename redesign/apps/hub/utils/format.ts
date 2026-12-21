// Dates in Lagos time, like the eHub API's own rules.
const TZ = 'Africa/Lagos'
const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, ...o })
export const fmtMonth = (iso: string) => f({ month: 'short' }).format(new Date(iso))
export const fmtDay = (iso: string) => f({ day: 'numeric' }).format(new Date(iso))
export const fmtDate = (iso: string) => f({ day: 'numeric', month: 'short' }).format(new Date(iso))
export const fmtTime = (iso: string) => new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
export const fmtWhen = (iso: string) => `${fmtDate(iso)}, ${fmtTime(iso)}`
export function ago(iso: string) {
  const s = (Date.now() - +new Date(iso)) / 1000
  if (s < 60) return 'just now'; if (s < 3600) return `${Math.floor(s / 60)}m ago`; if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d ago`; return fmtDate(iso)
}
export const fullName = (p: { first_name?: string | null; last_name?: string | null; firstName?: string | null; lastName?: string | null }) =>
  [p.first_name ?? p.firstName, p.last_name ?? p.lastName].filter(Boolean).join(' ') || 'Member'
export const initialsOf = (name: string) => name.split(/\s+/).map(s => s[0]).slice(0, 2).join('').toUpperCase()
const HUES = ['bg-brand', 'bg-sand', 'bg-coral', 'bg-sky', 'bg-lime', 'bg-sage', 'bg-steel', 'bg-mint']
export const hueOf = (id = '') => HUES[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length]
export const pad2 = (n: number) => String(n).padStart(2, '0')
export const roleLabel = (r = '') => ({ super_admin: 'Admin', chapter_admin: 'Chapter admin', cohort_member: 'Cohort member', club_member: 'Club member', community_member: 'Community', member: 'Community', investor: 'Investor', mentor: 'Mentor', employer: 'Employer', cofounder: 'Co-founder' } as Record<string, string>)[r] ?? r

// Add-to-calendar: a Google Calendar link, and an .ics file (Apple, Outlook) with reminders a day and an hour before.
type CalEvent = { id: string; title: string; starts_at: string; ends_at?: string | null; location?: string | null; meeting_link?: string | null; week_number?: number }
const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '')
const endOf = (e: CalEvent) => new Date(e.ends_at || +new Date(e.starts_at) + 2 * 3600e3)
const detailsOf = (e: CalEvent) => [`Venture Built${e.week_number ? `, week ${e.week_number}` : ''}.`, e.meeting_link && `Join: ${e.meeting_link}`, 'Details: https://hub.venturebuiltclub.com/events'].filter(Boolean).join('\n')
export function googleCalUrl(e: CalEvent) {
  const q = new URLSearchParams({ action: 'TEMPLATE', text: e.title, dates: `${stamp(new Date(e.starts_at))}/${stamp(endOf(e))}`, details: detailsOf(e), location: e.location || e.meeting_link || 'Online', ctz: 'Africa/Lagos' })
  return `https://calendar.google.com/calendar/render?${q}`
}
export function downloadIcs(e: CalEvent) {
  const esc = (t: string) => t.replace(/[\\;,]/g, m => `\\${m}`).replace(/\n/g, '\\n')
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Venture Built//Hub//EN', 'BEGIN:VEVENT', `UID:${e.id}@venturebuiltclub.com`, `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(new Date(e.starts_at))}`, `DTEND:${stamp(endOf(e))}`, `SUMMARY:${esc(e.title)}`, `DESCRIPTION:${esc(detailsOf(e))}`, `LOCATION:${esc(e.location || e.meeting_link || 'Online')}`,
    'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:Tomorrow', 'END:VALARM', 'BEGIN:VALARM', 'TRIGGER:-PT1H', 'ACTION:DISPLAY', 'DESCRIPTION:In an hour', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n')
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = `${e.title.replace(/[^\w]+/g, '-').slice(0, 40)}.ics`; a.click(); URL.revokeObjectURL(a.href)
}

// The one shared room (audit §2, P2): a person's portal, as a small tag on feed entries and directory rows.
// Cohort members read "Cohort"; everyone else on the student Hub reads "Club". Partners don't get a tag.
export function trackTag(role = ''): { label: string; cls: string } | null {
  if (role === 'cohort_member') return { label: 'Cohort', cls: 'bg-mint text-deep' }
  if (['club_member', 'community_member', 'member', 'cofounder'].includes(role)) return { label: 'Club', cls: 'bg-sky text-ink' }
  return null
}
