<script setup lang="ts">
const toast = useToast()
const op = useHubData('opportunities', () => api('opportunities').then(r => r.data), [] as any[])
const q = ref(''); const kind = ref('all'); const open = ref<string | null>(null)
const KIND: Record<string, string> = { job: 'Job', internship: 'Internship', gig: 'Gig', project: 'Student project', competition: 'Competition', hackathon: 'Hackathon', grant: 'Grant', fellowship: 'Fellowship', accelerator: 'Accelerator', perk: 'Perk', credits: 'Credits' }
const WORK = ['job', 'internship', 'gig', 'project']
const tone: Record<string, string> = { job: 'bg-brand', internship: 'bg-brand', gig: 'bg-mint', project: 'bg-mint', competition: 'bg-sand', hackathon: 'bg-sand', grant: 'bg-lime', perk: 'bg-sky', credits: 'bg-coral/50' }
// The ones that fit you come first: your skills, interests and what you're after, against each listing.
const { score, hasProfile } = useMatch()
const route = useRoute()
const view = ref<'foryou' | 'work' | 'all'>(route.query.open ? 'all' : 'foryou')
const fit = (o: any) => score(`${o.title} ${o.organisation} ${o.description}`, [o.kind])
const base = computed(() => op.data.value.filter((o: any) => !q.value || `${o.title} ${o.organisation} ${o.description}`.toLowerCase().includes(q.value.toLowerCase())))
const chips = computed(() => [{ value: 'all', label: 'All', n: base.value.length }, ...[...new Set(op.data.value.map((o: any) => o.kind))].map((v: any) => ({ value: v, label: KIND[v] ?? v, n: base.value.filter((o: any) => o.kind === v).length }))])
const list = computed(() => {
  const l = base.value.filter((o: any) => (kind.value === 'all' || o.kind === kind.value) && (view.value !== 'work' || WORK.includes(o.kind)))
  return view.value === 'foryou' ? l.map((o: any) => ({ o, f: fit(o) })).sort((a: any, b: any) => b.f.score - a.f.score).map((x: any) => x.o) : l
})
onMounted(() => { const id = route.query.open as string; if (id) setTimeout(() => { open.value = id; document.getElementById(`op-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }, 600) })
// Descriptions are written as "Label: text" lines (Fit for you, You get, Who can apply...).
function parts(d: string) {
  const out: { label: string; text: string }[] = []; const rest: string[] = []
  for (const line of (d || '').split('\n')) { const m = line.match(/^([A-Z][\w ]{2,24}):\s*(.+)$/); m ? out.push({ label: m[1], text: m[2] }) : line.trim() && rest.push(line) }
  return { fields: out, rest: rest.join('\n') }
}
const root = ref<HTMLElement>(); useReveal(root, () => op.status.value)
async function share(o: any) { try { await navigator.clipboard.writeText(o.link) } catch {} toast('Link copied') }
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Opportunities" title="Funding, programmes and prizes" lede="Hand-picked for student founders. Always check the programme’s own site for the current rules and deadline." />
    <div class="mb-4 flex flex-wrap items-center gap-3">
      <div class="tabs" role="tablist">
        <button role="tab" class="tab" :aria-selected="view === 'foryou'" @click="view = 'foryou'">For you</button>
        <button role="tab" class="tab" :aria-selected="view === 'work'" @click="view = 'work'">Jobs, gigs & projects</button>
        <button role="tab" class="tab" :aria-selected="view === 'all'" @click="view = 'all'">Everything</button>
      </div>
      <p v-if="view === 'foryou' && !hasProfile" class="text-sm text-ink/55">Add skills and interests to your profile to see your best matches first.</p>
    </div>
    <HubFilterBar v-model:q="q" v-model:active="kind" :chips="chips" placeholder="Search opportunities" :count="list.length" noun="open" />
    <HubState :status="op.status.value" :error="op.error.value" :empty="!list.length" empty-text="Nothing open right now." @retry="op.refresh()">
      <TransitionGroup tag="div" class="grid gap-3 md:grid-cols-2" move-class="transition duration-500 ease-[cubic-bezier(.22,1,.36,1)]" enter-from-class="opacity-0 scale-95" enter-active-class="transition duration-500" leave-active-class="hidden">
        <article v-for="o in list" :id="`op-${o.id}`" :key="o.id" data-r class="card flex flex-col p-6 scroll-mt-24" :class="route.query.open === o.id && 'ring-2 ring-brand'">
          <p v-if="fit(o).score >= 30" class="mb-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-brand/30 px-3 py-1 text-xs font-medium"><HubIcon name="spark" :size="12" /> Good fit: {{ fit(o).reasons.join(', ') }}</p>
          <div class="flex items-center gap-2"><span class="chip" :class="tone[o.kind] ?? 'bg-paper'">{{ KIND[o.kind] ?? o.kind }}</span><span v-if="o.deadline" class="ml-auto inline-flex items-center gap-1 text-xs text-ink/50"><HubIcon name="clock" :size="13" /> Closes {{ fmtDate(o.deadline) }}</span></div>
          <h2 class="mt-3 text-xl font-semibold tracking-tight">{{ o.title }}</h2>
          <p class="text-sm text-ink/50">{{ o.organisation }}</p>
          <dl class="mt-4 grid gap-2 text-sm sm:grid-cols-2">
            <div v-for="(f, i) in parts(o.description).fields.slice(0, 2)" :key="f.label" class="rounded-xl p-3" :class="i ? 'bg-paper' : 'bg-mint/50'"><dt class="label-mono text-ink/50">{{ f.label }}</dt><dd class="mt-1">{{ f.text }}</dd></div>
          </dl>
          <template v-if="parts(o.description).fields.length > 2 || parts(o.description).rest">
            <button class="mt-3 flex items-center justify-between text-sm font-medium" :aria-expanded="open === o.id" @click="open = open === o.id ? null : o.id">More details <HubIcon name="plus" :size="16" class="transition-transform duration-300" :class="open === o.id && 'rotate-45'" /></button>
            <div class="grid transition-[grid-template-rows] duration-500 ease-[cubic-bezier(.22,1,.36,1)]" :class="open === o.id ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'">
              <div class="overflow-hidden"><p v-for="f in parts(o.description).fields.slice(2)" :key="f.label" class="pt-2 text-sm text-ink/65"><span class="font-medium text-ink">{{ f.label }}:</span> {{ f.text }}</p><p v-if="parts(o.description).rest" class="whitespace-pre-line pt-2 text-sm text-ink/65">{{ parts(o.description).rest }}</p></div>
            </div>
          </template>
          <div class="mt-auto flex items-center gap-2 pt-5">
            <span v-if="o.location" class="inline-flex items-center gap-1 text-xs text-ink/50"><HubIcon name="pin" :size="13" /> {{ o.location }}</span>
            <button v-if="o.link" class="btn btn-sm btn-line ml-auto" @click="share(o)"><HubIcon name="share" :size="14" /> Share</button>
            <a v-if="o.link" :href="o.link" target="_blank" rel="noopener" class="btn btn-sm btn-ink">Apply <HubIcon name="arrow-up" :size="14" /></a>
          </div>
        </article>
      </TransitionGroup>
    </HubState>
  </div>
</template>
