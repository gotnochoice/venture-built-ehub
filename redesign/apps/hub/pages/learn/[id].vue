<script setup lang="ts">
const route = useRoute(); const toast = useToast()
const { lib, required, extras, requiredDone, unlocked, club } = useLearning()
const { verified } = useWatchLog()
const idx = computed(() => lib.data.value.findIndex((x: any) => x.id === route.params.id))
const m = computed(() => lib.data.value[idx.value])
const prev = computed(() => lib.data.value[idx.value - 1])
const next = computed(() => lib.data.value[idx.value + 1])
watch(() => lib.status.value, s => { if (s === 'ready' && !m.value) showError({ statusCode: 404, statusMessage: 'Module not found' }) }, { immediate: true })
const root = ref<HTMLElement>(); useReveal(root, () => lib.status.value)

// Lessons run in order: one opens when the one before it is done. Extras never block anything.
const lessons = computed(() => m.value ? required(m.value) : [])
const lessonOpen = (i: number) => i === 0 || !!lessons.value[i - 1]?.my_done
const current = ref<string | null>(null)
watch(lessons, ls => { if (!current.value || !ls.some((r: any) => r.id === current.value)) current.value = (ls.find((r: any, i: number) => !r.my_done && lessonOpen(i)) ?? ls[0])?.id ?? null }, { immediate: true })
const active = computed(() => m.value?.resources.find((r: any) => r.id === current.value))
const isVideo = (r: any) => !!ytId(r?.file_url)
// A video only counts once it has really played; a reading counts once you have opened it.
const opened = reactive<Record<string, boolean>>({})
const canFinish = (r: any) => r && (isVideo(r) ? verified(r.id) : opened[r.id])
async function setDone(r: any, done = true) {
  try {
    await api('resources', { method: 'POST', body: { action: 'progress', id: r.id, done } }); r.my_done = done
    if (done) {
      toast(club.value ? 'Marked as done' : isOptional(r) ? `Extra done · +${POINTS.extra} point` : `Lesson done · +${POINTS.lesson} points`)
      const i = lessons.value.findIndex((x: any) => x.id === r.id)
      if (i >= 0 && lessons.value[i + 1]) current.value = lessons.value[i + 1].id
    }
  } catch (e: any) { toast(e.message) }
}
const reflection = ref(''); const busy = ref(false)
async function complete() {
  busy.value = true
  try { await api('learn', { method: 'POST', body: { moduleId: m.value.id, reflection: reflection.value.trim() || undefined } }); m.value.completed = true; toast(club.value ? 'Module complete' : `Module complete · +${POINTS.module} points`) } catch (e: any) { toast(e.message) } finally { busy.value = false }
}

// Learning → work: opportunities that fit what this module teaches and what you're into.
const ops = useHubData('opportunities', () => api('opportunities').then(r => r.data), [] as any[])
const { score } = useMatch()
const related = computed(() => {
  const topic = `${m.value?.title ?? ''} ${m.value?.description ?? ''}`.toLowerCase().split(/\W+/).filter(w => w.length > 4)
  return ops.data.value.map((o: any) => { const t = `${o.title} ${o.description}`.toLowerCase(); return { o, s: score(t).score + topic.filter(w => t.includes(w)).length * 15 + (['job', 'internship', 'gig', 'project'].includes(o.kind) ? 10 : 0) } })
    .sort((a: any, b: any) => b.s - a.s).slice(0, 3).map((x: any) => x.o)
})
</script>

<template>
  <div ref="root">
    <NuxtLink to="/learn" class="mb-4 inline-flex items-center gap-1 text-sm text-ink/55 hover:text-ink"><HubIcon name="arrow" :size="14" class="rotate-180" /> {{ club ? 'Learn more' : 'Founder basics' }}</NuxtLink>
    <HubState skeleton="list" :status="lib.status.value" :error="lib.error.value" :rows="3" @retry="lib.refresh()">
      <template v-if="m && !unlocked(idx)">
        <div class="card p-10 text-center">
          <HubIcon name="lock" :size="28" class="mx-auto text-ink/40" />
          <h1 class="mt-3 text-2xl font-semibold">Module {{ m.moduleNumber }} opens after module {{ prev?.moduleNumber }}</h1>
          <p class="mt-2 text-ink/60">Finish “{{ prev?.title }}” first, or take the level check to start further along.</p>
          <NuxtLink :to="`/learn/${prev?.id}`" class="btn btn-ink mt-5">Go to module {{ prev?.moduleNumber }}</NuxtLink>
        </div>
      </template>
      <template v-else-if="m">
        <HubHead :key="m.id" :eyebrow="`Module ${m.moduleNumber}`" :title="m.title" :lede="m.description" />
        <p v-if="!m.resources.length" class="rounded-[22px] bg-white p-8 text-center text-ink/55">Lessons for this module are on the way.</p>
        <div v-else class="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <!-- The lesson in front of you -->
          <section v-if="active" class="card p-5 md:p-6">
            <p class="text-[11px] font-medium uppercase tracking-[.14em] text-ink/40">{{ isOptional(active) ? 'Dive deeper · optional' : `Lesson ${lessons.findIndex((r: any) => r.id === active.id) + 1} of ${lessons.length}` }}</p>
            <h2 class="mt-1 text-xl font-semibold tracking-tight">{{ active.title }}</h2>
            <p v-if="active.description" class="mt-1 text-sm text-ink/60">{{ active.description }}</p>
            <HubVideo v-if="isVideo(active)" :id="active.id" :key="active.id" :url="active.file_url" class="mt-4" />
            <a v-else :href="active.file_url" target="_blank" rel="noopener" class="mt-4 flex items-center gap-3 rounded-2xl bg-paper p-5 hover:bg-mint/50" @click="opened[active.id] = true">
              <HubIcon name="doc" /><span class="flex-1 font-medium">Open the reading</span><HubIcon name="arrow-up" :size="16" />
            </a>
            <div class="mt-4 flex flex-wrap items-center gap-3">
              <span v-if="active.my_done" class="chip bg-brand">Done ✓</span>
              <button v-else class="btn btn-ink" :disabled="!canFinish(active)" :class="!canFinish(active) && 'opacity-40'" @click="setDone(active)">Mark as done</button>
              <p v-if="!active.my_done && !canFinish(active)" class="text-xs text-ink/50">{{ isVideo(active) ? 'Unlocks after you’ve watched 90% of the video. Skipping ahead doesn’t count.' : 'Open the reading first.' }}</p>
            </div>
          </section>

          <aside class="space-y-4 lg:sticky lg:top-8">
            <div class="card p-2">
              <p class="px-3 pb-1 pt-2 text-[11px] font-medium uppercase tracking-[.14em] text-ink/40">Lessons, in order</p>
              <button v-for="(r, i) in lessons" :key="r.id" class="flex w-full items-center gap-3 rounded-xl p-3 text-left text-sm transition" :disabled="!lessonOpen(i)" :class="[r.id === current ? 'bg-mint/60' : lessonOpen(i) ? 'hover:bg-paper' : 'opacity-45']" @click="current = r.id">
                <span class="grid size-7 shrink-0 place-items-center rounded-full" :class="r.my_done ? 'bg-brand' : lessonOpen(i) ? 'bg-paper' : 'bg-paper'"><HubIcon :name="r.my_done ? 'check' : !lessonOpen(i) ? 'lock' : isVideo(r) ? 'play' : 'doc'" :size="13" /></span>
                <span class="flex-1 leading-snug">{{ r.title }}</span>
              </button>
            </div>
            <div v-if="extras(m).length" class="card p-2">
              <p class="px-3 pb-1 pt-2 text-[11px] font-medium uppercase tracking-[.14em] text-ink/40">Dive deeper · optional</p>
              <p class="px-3 pb-2 text-xs text-ink/50">Never needed to finish.<template v-if="!club"> +{{ POINTS.extra }} bonus point each.</template></p>
              <button v-for="r in extras(m)" :key="r.id" class="flex w-full items-center gap-3 rounded-xl p-3 text-left text-sm transition" :class="r.id === current ? 'bg-sand/60' : 'hover:bg-paper'" @click="current = r.id">
                <span class="grid size-7 shrink-0 place-items-center rounded-full" :class="r.my_done ? 'bg-brand' : 'bg-sand/60'"><HubIcon :name="r.my_done ? 'check' : isVideo(r) ? 'play' : 'doc'" :size="13" /></span>
                <span class="flex-1 leading-snug">{{ r.title }}</span>
              </button>
            </div>
          </aside>
        </div>

        <section class="card mt-6 p-6 md:max-w-2xl">
          <p v-if="m.completed" class="flex items-center gap-2 font-medium"><HubIcon name="check" /> You finished this module.</p>
          <p v-else-if="!requiredDone(m)" class="text-sm text-ink/60">Finish all {{ lessons.length }} lessons to complete the module and open the next one.</p>
          <form v-else class="space-y-3" @submit.prevent="complete">
            <h2 class="font-semibold">All lessons done. Complete the module?</h2>
            <textarea v-model="reflection" rows="3" class="field resize-none" placeholder="One thing you’ll do differently now (optional)" />
            <button class="btn btn-brand" :disabled="busy">Complete module<template v-if="!club"> · +{{ POINTS.module }} points</template></button>
          </form>
        </section>

        <section v-if="related.length" class="mt-6">
          <h2 class="text-lg font-semibold">Put this to work</h2>
          <p class="text-sm text-ink/55">Jobs, gigs and projects where what you’re learning here counts.</p>
          <div class="mt-3 grid gap-3 md:grid-cols-3">
            <NuxtLink v-for="o in related" :key="o.id" :to="`/opportunities?open=${o.id}`" class="card p-5 transition hover:-translate-y-0.5">
              <span class="chip bg-paper capitalize">{{ o.kind }}</span>
              <p class="mt-3 font-semibold leading-snug">{{ o.title }}</p>
              <p class="text-sm text-ink/50">{{ o.organisation }}</p>
            </NuxtLink>
          </div>
        </section>

        <nav class="mt-6 grid gap-3 sm:grid-cols-2" aria-label="More modules">
          <NuxtLink v-if="prev" :to="`/learn/${prev.id}`" class="card group p-5 transition hover:-translate-y-0.5"><span class="text-xs text-ink/45">← Previous</span><span class="mt-1 block font-semibold">{{ prev.title }}</span></NuxtLink>
          <span v-else />
          <NuxtLink v-if="next && m.completed" :to="`/learn/${next.id}`" class="card group p-5 text-right transition hover:-translate-y-0.5"><span class="text-xs text-ink/45">Next →</span><span class="mt-1 block font-semibold">{{ next.title }}</span></NuxtLink>
          <div v-else-if="next" class="card p-5 text-right opacity-60"><span class="text-xs text-ink/45">Next · opens when you complete this one</span><span class="mt-1 block font-semibold">{{ next.title }}</span></div>
          <NuxtLink v-else to="/learn" class="card p-5 text-right"><span class="text-xs text-ink/45">That’s the last one</span><span class="mt-1 block font-semibold">Back to the track</span></NuxtLink>
        </nav>
      </template>
    </HubState>
  </div>
</template>
