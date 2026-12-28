import type { Level } from '~/utils/learning'

// The learning track from /api/v1/learn, plus what the API cannot store yet: your placement and real watch time.
// Those two live on this device, per member, until the Hub API grows a place for them.
interface Placement { chosen: Level; placed: Level; score: number; at: string }

function stored<T>(key: string, fallback: T) {
  const { user } = useAuth()
  const k = computed(() => `vb-${key}:${user.value?.id ?? 'anon'}`)
  const state = useState<T>(`local-${key}`, () => fallback)
  const load = () => { try { state.value = JSON.parse(localStorage.getItem(k.value) || 'null') ?? fallback } catch { state.value = fallback } }
  if (import.meta.client) { load(); watch(k, load) }
  const save = (v: T) => { state.value = v; localStorage.setItem(k.value, JSON.stringify(v)) }
  return { state, save }
}

export function useWatchLog() {
  const { state, save } = stored<Record<string, { watched: number; duration: number }>>('watch', {})
  const record = (id: string, watched: number, duration: number) => save({ ...state.value, [id]: { watched, duration } })
  /** A video counts once 90% of its length has really played. */
  const verified = (id: string) => { const w = state.value[id]; return !!w && w.duration > 0 && w.watched >= w.duration * 0.9 }
  return { log: state, record, verified }
}

export function useLearning() {
  // The learn endpoint speaks camelCase for resources; the rest of the Hub uses the API's usual snake_case.
  const lib = useHubData('learn', () => api('learn').then(r => r.data.map((m: any) => ({
    ...m, resources: m.resources.map((x: any) => ({ id: x.id, title: x.title, description: x.description, resource_type: x.resourceType ?? x.resource_type, file_url: x.fileUrl ?? x.file_url, my_done: x.myDone ?? x.my_done ?? false })),
  }))), [] as any[])
  const { state: placement, save: savePlacement } = stored<Placement | null>('placement', null)
  const level = computed(() => placement.value?.placed)
  const start = computed(() => startIndex(level.value, lib.data.value.length))

  const required = (m: any) => m.resources.filter((r: any) => !isOptional(r))
  const extras = (m: any) => m.resources.filter((r: any) => isOptional(r))
  const requiredDone = (m: any) => required(m).every((r: any) => r.my_done)
  /** Step-by-step: a module opens once the one before it is complete. Placement opens everything before your start. */
  // For Club members this is "Learn more": optional material next to the Club class, so nothing in it is locked.
  const { user } = useAuth()
  const club = computed(() => user.value?.role === 'club_member')
  const unlocked = (_i: number) => true   // nothing is locked: every module is open (going in order is suggested)
  const skipped = (i: number) => !club.value && i < start.value && !lib.data.value[i]?.completed

  const points = computed(() => {
    let p = 0
    for (const m of lib.data.value) {
      for (const r of m.resources) if (r.my_done) p += isOptional(r) ? POINTS.extra : POINTS.lesson
      if (m.completed) p += POINTS.module
    }
    const mods = lib.data.value
    if (mods.length && mods.every((m: any, i: number) => m.completed || skipped(i))) p += POINTS.track
    if (placement.value && placement.value.placed === placement.value.chosen) p += POINTS.level
    return p
  })
  const doneCount = computed(() => lib.data.value.filter((m: any) => m.completed).length)
  return { lib, placement, savePlacement, level, start, required, extras, requiredDone, unlocked, skipped, points, doneCount, club }
}
