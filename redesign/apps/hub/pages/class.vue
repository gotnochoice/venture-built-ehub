<script setup lang="ts">
import { MODULE_LIBRARY } from '~/data/clubStages'
// Club class: the Club's 9 modules, in order. Each module: its lessons (watch the video, then the class test), then its
// assignment, then a couple of optional videos with a link to Learn more. Everything is visible from the start, but a lesson
// only opens once the one before it is handed in (the API enforces this too: backend/ehub/clubGate.js).
const route = useRoute(); const router = useRouter()
const cls = useHubData('club-class', () => api('assignments', { query: { class: 1 } }).then(r => r.data), null as any)
const lib = useHubData('library', () => api('resources').then(r => r.data ?? []), [] as any[])
const toast = useToast()

const STATUS: Record<string, [string, string]> = {
  done: ['Done', 'bg-mint'], sent_back: ['Fix it', 'bg-coral/40'], submitted: ['Handed in', 'bg-sky/50'], locked: ['Locked', 'bg-paper text-ink/45'], todo: ['Start', 'bg-sand'],
}
const low = (t?: string) => (t ?? '').trim().toLowerCase()
// Library items for a module, leaving out the videos that are already its compulsory lessons.
const libFor = (m: any) => {
  const lessons = (m.lessons ?? []).map((l: any) => low(l.title))
  return lib.data.value.filter((r: any) => MODULE_LIBRARY[m.number]?.includes(low(r.module_title)) && !lessons.some((t: string) => low(r.title).startsWith(t)))
}
const isVideo = (r: any) => r.resource_type === 'recording' || !!ytId(r.file_url)
// One or two optional videos per module (videos first), the rest are in Learn more.
const extrasFor = (m: any) => [...libFor(m)].sort((a, b) => Number(isVideo(b)) - Number(isVideo(a))).slice(0, 2)

const d = computed(() => cls.data.value)
const modules = computed<any[]>(() => d.value?.modules ?? [])
const next = computed(() => d.value?.stats?.next)
const nextModule = computed(() => modules.value.find(m => [...m.lessons, ...m.assignments].some((x: any) => x.id === next.value?.id)))
const complete = (m: any) => m.total > 0 && m.done === m.total
const modulesDone = computed(() => modules.value.filter(complete).length)

// Your founder level (the 2-minute check). It pops up by itself the first time a member opens the Club class.
const { level, placement } = useLearning()
const { user } = useAuth()
const placing = ref(false)
const LEVEL_ICON: Record<string, string> = { beginner: '🌱', intermediate: '🚀', expert: '🦅' }
const LEVEL_TIP: Record<string, string> = {
  beginner: 'Start at Module 1 and take it one lesson at a time.',
  intermediate: 'Modules 1 to 3 will go fast. Put your energy into users, market and first customers.',
  expert: 'Move quickly through Modules 1 to 5, then dig into customers, business model, team and pitching.',
}
onMounted(() => {
  const k = `vb-level-asked:${user.value?.id}`
  if (!level.value && !localStorage.getItem(k)) setTimeout(() => { if (!level.value && !route.query.lesson) { localStorage.setItem(k, '1'); placing.value = true } }, 1200)
})

// Opening a lesson loads its module to get the video, the class test and your last hand-in.
const openId = computed(() => route.query.lesson as string | undefined)
const lesson = ref<any>(null); const loading = ref(false)
const openRow = computed(() => modules.value.flatMap(m => m.lessons).find((l: any) => l.id === openId.value))
async function load(id?: string) {
  lesson.value = null; if (!id || !openRow.value) return
  loading.value = true
  try { const w = await api('weeks', { query: { id: openRow.value.weekId } }); lesson.value = (w.data?.assignments ?? []).find((a: any) => a.id === id) ?? null } catch (e: any) { toast(e.message) } finally { loading.value = false }
}
watch([openId, () => cls.status.value], ([id, s]) => s === 'ready' && load(id), { immediate: true })
const open = (l: any) => l.kind === 'lesson' ? router.push({ query: { lesson: l.id } }) : navigateTo({ path: '/curriculum', query: { week: l.weekNumber, tab: 'assignment' } })
const close = () => router.push({ query: {} })
const nextLabel = (x: any) => x?.kind === 'lesson' ? 'Lesson and class test' : 'Assignment'

async function done(r: any) {
  const ok = !r.my_done
  try { await api('resources', { method: 'POST', body: { action: 'progress', id: r.id, done: ok } }); r.my_done = ok } catch (e: any) { toast(e.message) }
}
const list = ref<any[]>([]); const at = ref<number | null>(null)
const play = (m: any, r: any) => { list.value = extrasFor(m); at.value = list.value.indexOf(r) }
const root = ref<HTMLElement>(); useReveal(root, () => cls.status.value)
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Club class" :title="d?.cohort?.name ?? 'Club class'" lede="9 modules, one step at a time. Watch each lesson, take its class test, then do the module's assignment. The next lesson opens when you finish the one before.">
      <NuxtLink to="/curriculum" class="btn btn-sm btn-line">Module guide</NuxtLink>
    </HubHead>
    <HubState skeleton="list" :status="cls.status.value" :error="cls.error.value" :empty="!d" empty-text="The Club class is for Club members." :rows="3" @retry="cls.refresh()">
      <!-- One lesson open -->
      <div v-if="openId">
        <button class="mb-4 text-sm text-ink/55 hover:text-ink" @click="close">← All modules</button>
        <HubSkeleton v-if="loading" variant="form" :rows="4" />
        <div v-else-if="lesson" class="card p-6">
          <p class="lbl">Module {{ openRow?.weekNumber }} · Lesson and class test</p>
          <h2 class="mt-1 text-xl font-semibold tracking-tight">{{ lesson.title }}</h2>
          <p v-if="lesson.brief" class="mt-1 text-sm text-ink/60">{{ lesson.brief }}</p>
          <p v-if="lesson.locked" class="mt-4 rounded-2xl bg-paper p-4 text-sm">🔒 This lesson opens when you finish “{{ lesson.locked_by }}”.</p>
          <HubLesson v-else :key="lesson.id" :lesson="lesson" @done="cls.refresh().then(() => load(openId))" />
        </div>
        <p v-else class="card p-6 text-ink/60">That lesson isn't available.</p>
      </div>

      <template v-else>
        <section data-r class="card mb-4 flex flex-wrap items-center gap-4 p-5" :class="level ? '' : 'bg-sand'">
          <span class="grid size-14 shrink-0 place-items-center rounded-full bg-white text-3xl ring-4 ring-mint">{{ level ? LEVEL_ICON[level] : '🧭' }}</span>
          <div class="min-w-0 flex-1">
            <p class="lbl">Your founder level</p>
            <p v-if="level" class="mt-1 text-lg font-semibold">{{ LEVEL_LABEL[level] }}<span v-if="placement && placement.placed === placement.chosen" class="ml-2 text-sm font-normal text-ink/50">confirmed ✓</span></p>
            <p v-else class="mt-1 text-lg font-semibold">Find your level in 2 minutes</p>
            <p class="text-sm text-ink/60">{{ level ? LEVEL_TIP[level] : 'Answer 5 quick questions so you know where to put your energy in the 9 modules.' }}</p>
          </div>
          <button class="btn btn-sm" :class="level ? 'btn-line' : 'btn-ink'" @click="placing = true">{{ level ? 'Retake' : 'Find my level' }}</button>
        </section>
        <section data-r class="card mb-4 grid gap-5 p-6 md:grid-cols-[1fr_320px]">
          <div>
            <p class="lbl">Your progress</p>
            <p class="mt-1 text-3xl font-semibold">{{ modulesDone }} <span class="text-ink/40">of {{ modules.length }} modules</span></p>
            <div class="mt-3 h-2 overflow-hidden rounded-full bg-paper"><div class="h-full rounded-full bg-brand transition-all" :style="{ width: `${modules.length ? modulesDone / modules.length * 100 : 0}%` }" /></div>
            <p class="mt-2 text-sm text-ink/55">{{ d.stats.done }} of {{ d.stats.total }} lessons<span v-if="d.stats.assignments"> · {{ d.stats.assignmentsDone }} of {{ d.stats.assignments }} assignments</span><span v-if="d.stats.late"> · {{ d.stats.late }} late</span></p>
            <NuxtLink to="/progress" class="mt-2 inline-block text-sm font-medium text-deep underline underline-offset-4">See your full progress and points</NuxtLink>
          </div>
          <div class="rounded-2xl bg-ink p-5 text-white">
            <p class="lbl text-white/50">Up next</p>
            <template v-if="next"><p class="mt-1 font-semibold">{{ next.title }}</p><p class="text-sm text-white/55">Module {{ next.weekNumber }} · {{ nextLabel(next) }}</p>
              <button class="btn btn-sm btn-brand mt-3" @click="open(next)">{{ next.kind === 'lesson' ? 'Open lesson' : 'Open assignment' }}</button></template>
            <p v-else class="mt-1 text-sm text-white/70">You're all caught up. 🎉</p>
          </div>
        </section>
        <p v-if="d.needsSetup" data-r class="mb-4 rounded-2xl bg-sand p-4 text-sm">The Club lessons are being switched on. Use Learn more for now.</p>

        <div class="grid gap-3">
          <details v-for="m in modules" :key="m.id" data-r class="card group p-0" :open="m.id === nextModule?.id">
            <summary class="flex cursor-pointer list-none items-center gap-4 p-5">
              <span class="grid size-10 shrink-0 place-items-center rounded-2xl font-mono text-sm" :class="complete(m) ? 'bg-brand' : m.locked ? 'bg-paper text-ink/40' : 'bg-sand'">{{ m.locked ? '🔒' : pad2(m.number) }}</span>
              <span class="flex-1"><span class="block text-xs text-ink/45">Module {{ m.number }}</span><span class="block font-semibold">{{ m.title }}</span>
                <span class="block text-xs text-ink/50">{{ m.lessons.length }} lesson{{ m.lessons.length === 1 ? '' : 's' }}<template v-if="m.assignments.length"> · {{ m.assignments.length }} assignment{{ m.assignments.length === 1 ? '' : 's' }}</template> · {{ m.done }} of {{ m.total }} done</span></span>
              <span v-if="complete(m)" class="chip bg-mint">Complete</span>
              <HubIcon name="chevron" :size="16" class="text-ink/40 transition group-open:rotate-180" />
            </summary>
            <div class="grid gap-2 px-5 pb-5">
              <p v-if="m.about" class="whitespace-pre-line rounded-2xl bg-paper/70 p-4 text-sm text-ink/70">{{ m.about }}</p>
              <button v-for="(l, i) in m.lessons" :key="l.id" class="flex items-start gap-3 rounded-2xl bg-paper p-3 text-left transition hover:bg-mint/40" :class="l.status === 'locked' && 'cursor-not-allowed opacity-75 hover:bg-paper'" :disabled="l.status === 'locked'" @click="open(l)">
                <span class="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-white text-xs">{{ l.status === 'locked' ? '🔒' : l.status === 'done' ? '✓' : i + 1 }}</span>
                <span class="min-w-0 flex-1">
                  <span class="block text-sm font-medium">{{ l.title }}</span>
                  <span v-if="l.brief" class="mt-0.5 line-clamp-2 block text-xs text-ink/55">{{ l.brief }}</span>
                  <span class="mt-1 block text-xs text-ink/50">▶ {{ l.minutes ? `${l.minutes} min video` : 'Video' }} → class test<template v-if="l.score != null"> · test {{ l.score }}%</template><template v-if="l.mark != null"> · written {{ l.mark }}/5</template></span>
                  <span v-if="l.status === 'locked' && l.lockedBy" class="mt-1 block text-xs text-ink/50">Opens when you finish “{{ l.lockedBy }}”</span>
                </span>
                <span class="chip shrink-0" :class="STATUS[l.status]?.[1]">{{ STATUS[l.status]?.[0] ?? l.status }}</span>
              </button>
              <button v-for="t in m.assignments" :key="t.id" class="flex items-start gap-3 rounded-2xl p-3 text-left ring-1 ring-ink/10 transition hover:bg-mint/30" :class="t.status === 'locked' && 'cursor-not-allowed opacity-75 hover:bg-transparent'" :disabled="t.status === 'locked'" @click="open(t)">
                <span class="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-sand text-xs">{{ t.status === 'locked' ? '🔒' : '✎' }}</span>
                <span class="min-w-0 flex-1">
                  <span class="block text-xs text-ink/45">Assignment</span>
                  <span class="block text-sm font-medium">{{ t.title }}</span>
                  <span v-if="t.status === 'locked'" class="mt-1 block text-xs text-ink/50">Opens when you finish this module's lessons</span>
                  <span v-else-if="t.mark != null" class="mt-1 block text-xs text-ink/50">Marked {{ t.mark }}/10</span>
                  <span v-else-if="t.dueAt" class="mt-1 block text-xs text-ink/50">Due {{ fmtDate(t.dueAt) }}</span>
                </span>
                <span class="chip shrink-0" :class="STATUS[t.status]?.[1]">{{ t.status === 'submitted' ? 'Waiting for a mark' : STATUS[t.status]?.[0] ?? t.status }}</span>
              </button>
              <template v-if="extrasFor(m).length">
                <p class="lbl mt-3">Want more? · optional</p>
                <div v-for="r in extrasFor(m)" :key="r.id" class="flex items-center gap-3 rounded-2xl p-2.5 ring-1 ring-ink/[.07]">
                  <HubIcon :name="isVideo(r) ? 'play' : 'doc'" :size="15" class="text-ink/45" />
                  <button class="flex-1 text-left text-sm hover:underline" @click="play(m, r)">{{ r.title }}</button>
                  <button class="chip" :class="r.my_done && 'chip-on'" @click="done(r)">{{ r.my_done ? 'Done ✓' : 'Mark done' }}</button>
                </div>
                <NuxtLink :to="{ path: '/learn', query: { module: m.number } }" class="mt-1 text-sm font-medium text-deep underline underline-offset-4">See all in Learn more →</NuxtLink>
              </template>
            </div>
          </details>
        </div>
      </template>
    </HubState>
    <HubPlayer v-model="at" :items="list" title="Want more?" @toggle="done" />
    <HubPlacement v-model="placing" club />
  </div>
</template>
