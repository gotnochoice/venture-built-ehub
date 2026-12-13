<script setup lang="ts">
import { founderTests } from '~/data/resources'
// The Cohort library: your chapter's own uploads plus every learn-module video and reading, grouped by module.
const lib = useHubData('library', () => api('resources').then(r => r.data ?? []), [] as any[])
const toast = useToast()
const tab = ref<'all' | 'videos' | 'materials' | 'tests'>('all'); const q = ref('')
const isVideo = (r: any) => r.resource_type === 'recording' || !!ytId(r.file_url) || /vimeo|drive\.google/.test(r.file_url ?? '')
const LABEL: Record<string, string> = { recording: 'Video', slide: 'Slides', book: 'Book', article: 'Article', guide: 'Guide', template: 'Template' }
const match = (r: any) => !q.value || `${r.title} ${r.description} ${r.category} ${r.module_title}`.toLowerCase().includes(q.value.toLowerCase())
const items = computed(() => lib.data.value.filter((r: any) => (tab.value === 'all' || (tab.value === 'videos') === isVideo(r)) && match(r)))
const groups = computed(() => {
  const m = new Map<string, { n: number | null; title: string; desc?: string; rows: any[] }>()
  for (const r of items.value) {
    const k = r.module_title ?? '~'
    if (!m.has(k)) m.set(k, { n: r.module_number ?? null, title: r.module_title ?? 'Also in the library', desc: r.module_description, rows: [] })
    m.get(k)!.rows.push(r)
  }
  return [...m.values()].sort((a, b) => (a.n ?? 999) - (b.n ?? 999))
})
const tests = computed(() => founderTests.filter(t => !q.value || `${t.name} ${t.question} ${t.how}`.toLowerCase().includes(q.value.toLowerCase())))
const tabs = computed(() => [
  { v: 'all', l: 'All', n: lib.data.value.length }, { v: 'videos', l: 'Videos', n: lib.data.value.filter(isVideo).length },
  { v: 'materials', l: 'Materials', n: lib.data.value.filter((r: any) => !isVideo(r)).length }, { v: 'tests', l: 'Founder tests', n: founderTests.length },
])
const playing = ref<any>(null)
const ext = (u: string) => window.open(u, '_blank', 'noopener')
async function done(r: any) { const ok = !r.my_done; try { await api('resources', { method: 'POST', body: { action: 'progress', id: r.id, done: ok } }); r.my_done = ok } catch (e: any) { toast(e.message) } }
const root = ref<HTMLElement>(); useReveal(root, () => lib.status.value)
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Resources" title="The library" lede="Every video, reading and template from the programme, in module order. Your chapter's own uploads are here too." />
    <div class="mb-4 flex flex-wrap items-center gap-3">
      <div class="tabs" role="tablist"><button v-for="t in tabs" :key="t.v" class="tab" role="tab" :aria-selected="tab === t.v" @click="tab = t.v as any">{{ t.l }} <span class="opacity-50">{{ t.n }}</span></button></div>
      <input v-model="q" class="field ml-auto max-w-xs" placeholder="Search the library" aria-label="Search the library">
    </div>

    <div v-if="tab === 'tests'" class="grid gap-3 md:grid-cols-2">
      <article v-for="t in tests" :key="t.name" data-r class="card p-6">
        <p class="lbl">{{ t.by ?? 'Founder test' }}</p><h2 class="mt-1 text-lg font-semibold">{{ t.name }}</h2>
        <p class="mt-2 font-medium">{{ t.question }}</p><p class="mt-3 text-sm text-ink/65"><b>How:</b> {{ t.how }}</p><p class="mt-1 text-sm text-ink/65"><b>You pass when:</b> {{ t.pass }}</p>
      </article>
      <p v-if="!tests.length" class="card p-8 text-center text-ink/55 md:col-span-2">Nothing matches “{{ q }}”.</p>
    </div>
    <HubState v-else :status="lib.status.value" :error="lib.error.value" :empty="!items.length" :empty-text="q ? `Nothing matches “${q}”.` : 'No resources here yet. Check back after the first session.'" :rows="4" @retry="lib.refresh()">
      <div class="grid gap-3">
        <details v-for="(g, i) in groups" :key="g.title" data-r class="card group p-0" :open="!!q || tab !== 'all' || i === 0">
          <summary class="flex cursor-pointer list-none items-center gap-4 p-5">
            <span class="grid size-10 shrink-0 place-items-center rounded-2xl bg-paper font-mono text-sm">{{ g.n != null ? pad2(g.n) : '+' }}</span>
            <span class="flex-1"><span class="block font-semibold">{{ g.title }}</span><span class="block text-xs text-ink/50">{{ g.rows.filter(isVideo).length }} videos · {{ g.rows.filter(r => !isVideo(r)).length }} readings · {{ g.rows.filter(r => r.my_done).length }} done</span></span>
            <HubIcon name="chevron" :size="16" class="text-ink/40 transition group-open:rotate-180" />
          </summary>
          <div class="px-5 pb-5">
            <p v-if="g.desc" class="mb-3 text-sm text-ink/60">{{ g.desc }}</p>
            <div v-if="g.rows.some(isVideo)" class="mb-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <button v-for="r in g.rows.filter(isVideo)" :key="r.id" class="overflow-hidden rounded-2xl bg-paper text-left transition hover:ring-2 hover:ring-brand" @click="ytId(r.file_url) ? playing = r : ext(r.file_url)">
                <div class="relative aspect-video bg-ink/80"><img v-if="ytId(r.file_url)" :src="`https://i.ytimg.com/vi/${ytId(r.file_url)}/mqdefault.jpg`" alt="" class="size-full object-cover opacity-90" loading="lazy">
                  <span class="absolute inset-0 grid place-items-center"><span class="grid size-11 place-items-center rounded-full bg-white/90"><HubIcon name="play" :size="16" /></span></span>
                  <span v-if="r.my_done" class="chip absolute right-2 top-2 bg-brand">Done</span></div>
                <p class="p-3 text-sm font-medium">{{ r.title }}</p>
              </button>
            </div>
            <div v-for="r in g.rows.filter(r => !isVideo(r))" :key="r.id" class="flex items-center gap-3 border-t border-ink/[.06] py-2.5">
              <HubIcon name="doc" :size="15" class="text-ink/45" />
              <a :href="r.file_url" target="_blank" rel="noopener" class="flex-1 text-sm hover:underline">{{ r.title }}</a>
              <span class="chip">{{ LABEL[r.resource_type] ?? r.resource_type }}</span>
              <button class="chip" :class="r.my_done && 'chip-on'" @click="done(r)">{{ r.my_done ? 'Done ✓' : 'Mark done' }}</button>
            </div>
          </div>
        </details>
      </div>
    </HubState>

    <HubModal :model-value="!!playing" :title="playing?.title" wide @update:model-value="playing = null">
      <template v-if="playing">
        <HubVideo :id="`res-${playing.id}`" :url="playing.file_url" />
        <div class="mt-4 flex items-center gap-3"><p class="flex-1 text-sm text-ink/55">{{ playing.description }}</p><button class="btn btn-sm" :class="playing.my_done ? 'btn-line' : 'btn-ink'" @click="done(playing)">{{ playing.my_done ? 'Watched ✓' : 'Mark as watched' }}</button></div>
      </template>
    </HubModal>
  </div>
</template>
