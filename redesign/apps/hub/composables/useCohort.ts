// The signed-in member's cohort: membership, the 12 weeks, live sessions and assignments, from the eHub API.
export interface Week { id: string; week_number: number; title: string; format: string; items_total: number; items_done: number; first_session_at: string | null }
export interface Session { id: string; week_id: string; week_number: number; title: string; format: string; scope: string; starts_at: string; ends_at: string | null; location: string | null; meeting_link: string | null; recording_url: string | null; my_rsvp_status: string | null; my_checked_in: boolean }
export interface Assignment { id: string; title: string; brief: string; week_id: string; week_number: number; kind: string; due_at: string | null; my_submission_id: string | null; my_submission_status: string | null; pitch_section?: string }
export interface Membership { id: string; status: string; cohort_id: string; cohort_name: string; cohort_status: string; chapter_id: string; chapter_name: string }

export function useCohort() {
  const { data, status, error, refresh } = useHubData('cohort', async () => {
    const m = (await api<{ data: Membership | null }>('memberships')).data
    if (!m?.cohort_id) return { membership: m, weeks: [] as Week[], sessions: [] as Session[], assignments: [] as Assignment[] }
    const q = { cohortId: m.cohort_id }
    const [w, s, a] = await Promise.all([api<{ data: Week[] }>('weeks', { query: q }), api<{ data: Session[] }>('sessions', { query: q }), api<{ data: Assignment[] }>('assignments', { query: q })])
    return { membership: m, weeks: w.data, sessions: s.data.sort((x, y) => +new Date(x.starts_at) - +new Date(y.starts_at)), assignments: a.data }
  }, { membership: null as Membership | null, weeks: [] as Week[], sessions: [] as Session[], assignments: [] as Assignment[] })

  const now = Date.now()
  const upcoming = computed(() => data.value.sessions.filter(s => +new Date(s.starts_at) >= now - 3 * 3600e3))
  // The current week is the week of the next session; after the last one, the last week.
  const currentWeek = computed(() => upcoming.value[0]?.week_number ?? (data.value.weeks.at(-1)?.week_number || 1))
  const totalWeeks = computed(() => data.value.weeks.length || 12)
  const done = (a: Assignment) => !!a.my_submission_status && a.my_submission_status !== 'draft'
  // Check-in window: from 1 hour before a session starts until 3 hours after.
  const live = computed(() => data.value.sessions.find(s => { const t = +new Date(s.starts_at); return Date.now() > t - 3600e3 && Date.now() < t + 3 * 3600e3 }) ?? null)
  async function checkIn(s: Session, code?: string) {
    await api('attendance', { method: 'POST', body: { sessionId: s.id, code: code?.trim() || undefined } })
    s.my_checked_in = true
    clearNuxtState('hub-attendance'); clearNuxtState('hub-attendance-status')
  }
  // The one "what next" rule, shared by the Dashboard and Curriculum: the earliest hand-in still open up to this week.
  const nextTask = computed(() => data.value.assignments.filter(a => !done(a) && a.kind !== 'lesson' && a.week_number <= currentWeek.value).sort((x, y) => x.week_number - y.week_number)[0] ?? null)
  return { data, status, error, refresh, upcoming, currentWeek, totalWeeks, done, live, checkIn, nextTask, inCohort: computed(() => !!data.value.membership?.cohort_id) }
}
