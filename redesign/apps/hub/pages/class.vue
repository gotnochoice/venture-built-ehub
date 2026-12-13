<script setup lang="ts">
// Club class: the Club track's graded video lessons, grouped into six stages, plus the library material for each stage.
const route = useRoute(); const router = useRouter()
const cls = useHubData('club-class', () => api('assignments', { query: { class: 1 } }).then(r => r.data), null as any)
const lib = useHubData('library', () => api('resources').then(r => r.data ?? []), [] as any[])
const toast = useToast()

const STATUS: Record<string, [string, string]> = {
  done: ['Done', 'bg-mint'], sent_back: ['Fix it', 'bg-coral/40'], submitted: ['Handed in', 'bg-sky/50'], locked: ['Not open yet', 'bg-paper text-ink/45'], todo: ['To do', 'bg-sand'],
}
// Library modules that belong to each stage: the same list the backend uses (backend/ehub/clubPath.js).
const STAGE_MODULES: Record<string, string[]> = {
  ideation: ['how startups work', 'finding a real problem', 'co-founder dynamics'],
  problem: ['problem validation'],
  solution: ['building a first prototype / mvp', 'competitive analysis & positioning'],
  validation: ['solution validation', 'getting your first customers'],
  market: ['market size & why now', 'business model & unit economics', 'basic growth & metrics', 'product-market fit', 'hiring & team building', 'startup legal basics (nigeria)'],
  pitching: ['pitching basics', 'fundraising in africa', 'common founder mistakes'],
}
const libFor = (key: string) => lib.data.value.filter((r: any) => STAGE_MODULES[key]?.includes((r.module_title ?? '').trim().toLowerCase()))
const d = computed(() => cls.data.value)
const next = computed(() => d.value?.stats?.next)

// Opening a lesson loads its week to get the questions and your last hand-in.
const openId = computed(() => route.query.lesson as string | undefined)
const lesson = ref<any>(null); const loading = ref(false)
async function load(id?: string) {
  lesson.value = null; if (!id) return
  const row = [...(d.value?.stages ?? []).flatMap((s: any) => s.lessons), ...(d.value?.other ?? [])].find((l: any) => l.id === id)
  if (!row) return
  loading.value = true
  try { const w = await api('weeks', { query: { id: row.weekId } }); lesson.value = (w.data?.assignments ?? []).find((a: any) => a.id === id) ?? null } catch (e: any) { toast(e.message) } finally { loading.value = false }
}
watch([openId, () => cls.status.value], ([id, s]) => s === 'ready' && load(id), { immediate: true })
const open = (l: any) => router.push({ query: { lesson: l.id } })
const close = () => router.push({ query: {} })
async function done(r: any) {
  const ok = !r.my_done
  try { await api('resources', { method: 'POST', body: { action: 'progress', id: r.id, done: ok } }); r.my_done = ok } catch (e: any) { toast(e.message) }
}
// Stage material plays in the Hub's player, with Next through the stage.
const list = ref<any[]>([]); const at = ref<number | null>(null)
const root = ref<HTMLElement>(); useReveal(root, () => cls.status.value)
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Club class" :title="d?.cohort?.name ?? 'Club class'" lede="Six stages, from idea to pitch. Watch each lesson, answer the questions and hand in a short summary.">
      <NuxtLink to="/curriculum" class="btn btn-sm btn-line">Curriculum</NuxtLink>
    </HubHead>
    <HubState :status="cls.status.value" :error="cls.error.value" :empty="!d" empty-text="The Club class is for Club members." :rows="3" @retry="cls.refresh()">
      <!-- One lesson open -->
      <div v-if="openId">
        <button class="mb-4 text-sm text-ink/55 hover:text-ink" @click="close">← All lessons</button>
        <div v-if="loading" class="h-64 animate-pulse rounded-[22px] bg-white/70" />
        <HubLesson v-else-if="lesson" :key="lesson.id" :lesson="lesson" @done="cls.refresh().then(() => load(openId))" />
        <p v-else class="card p-6 text-ink/60">That lesson isn't available.</p>
      </div>

      <template v-else>
        <section data-r class="card mb-4 grid gap-5 p-6 md:grid-cols-[1fr_320px]">
          <div>
            <p class="lbl">Your progress</p>
            <p class="mt-1 text-3xl font-semibold">{{ d.stats.done }} <span class="text-ink/40">of {{ d.stats.total }} lessons</span></p>
            <div class="mt-3 h-2 overflow-hidden rounded-full bg-paper"><div class="h-full rounded-full bg-brand transition-all" :style="{ width: `${d.stats.total ? d.stats.done / d.stats.total * 100 : 0}%` }" /></div>
            <p class="mt-2 text-sm text-ink/55">{{ d.stages.filter((s: any) => s.total && s.done === s.total).length }} of 6 stage badges earned<span v-if="d.stats.late"> · {{ d.stats.late }} handed in late</span></p>
          </div>
          <div class="rounded-2xl bg-ink p-5 text-white">
            <p class="lbl text-white/50">Up next</p>
            <template v-if="next"><p class="mt-1 font-semibold">{{ next.title }}</p><p class="text-sm text-white/55">Week {{ next.weekNumber }}<span v-if="next.dueAt"> · due {{ fmtDate(next.dueAt) }}</span></p>
              <button class="btn btn-sm btn-brand mt-3" @click="open(next)">Open lesson</button></template>
            <p v-else class="mt-1 text-sm text-white/70">You're all caught up.</p>
          </div>
        </section>
        <p v-if="d.needsSetup" data-r class="mb-4 rounded-2xl bg-sand p-4 text-sm">Graded lessons are being switched on. Use the library material below for now.</p>

        <div class="grid gap-3">
          <details v-for="(s, i) in d.stages" :key="s.key" data-r class="card group p-0" :open="s.lessons.some((l: any) => l.id === next?.id)">
            <summary class="flex cursor-pointer list-none items-center gap-4 p-5">
              <span class="grid size-10 shrink-0 place-items-center rounded-2xl font-mono text-sm" :class="s.total && s.done === s.total ? 'bg-brand' : 'bg-paper'">{{ pad2(i + 1) }}</span>
              <span class="flex-1"><span class="block font-semibold">{{ s.label }}</span><span class="block text-xs text-ink/50">{{ s.total ? `${s.done} of ${s.total} lessons` : `${libFor(s.key).length} readings and videos` }}</span></span>
              <span v-if="s.total && s.done === s.total" class="chip bg-mint">Badge earned</span>
              <HubIcon name="chevron" :size="16" class="text-ink/40 transition group-open:rotate-180" />
            </summary>
            <div class="grid gap-2 px-5 pb-5">
              <button v-for="l in s.lessons" :key="l.id" class="flex items-center gap-3 rounded-2xl bg-paper p-3 text-left transition hover:bg-mint/40 disabled:opacity-60" :disabled="l.status === 'locked'" @click="open(l)">
                <HubIcon name="play" :size="16" class="text-deep" />
                <span class="flex-1"><span class="block text-sm font-medium">{{ l.title }}</span><span class="block text-xs text-ink/50">Week {{ l.weekNumber }}<span v-if="l.status === 'locked' && l.opensAt"> · opens {{ fmtDate(l.opensAt) }}</span><span v-else-if="l.dueAt"> · due {{ fmtDate(l.dueAt) }}</span><span v-if="l.late"> · late</span></span></span>
                <span v-if="l.score != null" class="text-xs text-ink/55">{{ l.score }}%</span>
                <span class="chip" :class="STATUS[l.status]?.[1]">{{ STATUS[l.status]?.[0] ?? l.status }}</span>
              </button>
              <template v-if="libFor(s.key).length">
                <p class="lbl mt-2">{{ s.lessons.length ? 'Go deeper · optional' : 'Work through these' }}</p>
                <div v-for="r in libFor(s.key)" :key="r.id" class="flex items-center gap-3 rounded-2xl p-2.5 ring-1 ring-ink/[.07]">
                  <HubIcon :name="r.resource_type === 'recording' || ytId(r.file_url) ? 'play' : 'doc'" :size="15" class="text-ink/45" />
                  <button class="flex-1 text-left text-sm hover:underline" @click="list = libFor(s.key); at = list.indexOf(r)">{{ r.title }}</button>
                  <button class="chip" :class="r.my_done && 'chip-on'" @click="done(r)">{{ r.my_done ? 'Done ✓' : 'Mark done' }}</button>
                </div>
              </template>
            </div>
          </details>
          <details v-if="d.other?.length" data-r class="card p-0">
            <summary class="cursor-pointer list-none p-5 font-semibold">More lessons <span class="chip ml-2">{{ d.other.length }}</span></summary>
            <div class="grid gap-2 px-5 pb-5"><button v-for="l in d.other" :key="l.id" class="flex items-center gap-3 rounded-2xl bg-paper p-3 text-left" @click="open(l)"><span class="flex-1 text-sm">{{ l.title }}</span><span class="chip" :class="STATUS[l.status]?.[1]">{{ STATUS[l.status]?.[0] }}</span></button></div>
          </details>
        </div>
      </template>
    </HubState>
    <HubPlayer v-model="at" :items="list" title="Go deeper" @toggle="done" />
  </div>
</template>
