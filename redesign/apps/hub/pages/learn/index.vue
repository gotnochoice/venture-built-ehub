<script setup lang="ts">
import { founderTests } from '~/data/resources'
import { STAGE_MODULES, STAGE_LABEL, MODULE_LIBRARY, MODULE_NAMES } from '~/data/clubStages'
const { lib, placement, level, unlocked, skipped, required, points, doneCount, club } = useLearning()
// Club members arrive from a Club class module (?stage=...): show the material for that part first, with a way to see it all.
const route = useRoute(); const router = useRouter()
// ?module=N (a Club class module) or the older ?stage=... link.
const modNo = computed(() => { const n = Number(route.query.module); return club.value && MODULE_LIBRARY[n] ? n : 0 })
const stage = computed(() => modNo.value ? `m${modNo.value}` : club.value && typeof route.query.stage === 'string' && STAGE_MODULES[route.query.stage] ? route.query.stage : '')
const stageTitles = computed(() => modNo.value ? MODULE_LIBRARY[modNo.value] : STAGE_MODULES[stage.value] ?? [])
const stageLabel = computed(() => modNo.value ? `Module ${modNo.value}: ${MODULE_NAMES[modNo.value]}` : STAGE_LABEL[stage.value])
const inStage = (m: any) => !stage.value || stageTitles.value.includes((m.title ?? '').trim().toLowerCase())
const all = computed(() => lib.data.value.map((m: any, i: number) => ({ m, i })))
const matched = computed(() => all.value.filter(({ m }) => inStage(m)))
// If nothing in the library matches this module yet, show everything rather than an empty page.
const shown = computed(() => matched.value.length ? matched.value : all.value)
// Club members see the library grouped under the 9 Club class modules, in class order; anything not tied to a module comes last.
const modOf = (m: any) => { const t = (m.title ?? '').trim().toLowerCase(); return Number(Object.keys(MODULE_LIBRARY).find(k => MODULE_LIBRARY[+k].includes(t)) || 0) }
const groups = computed(() => {
  if (!club.value || stage.value) return [{ key: 'all', label: '', items: shown.value }]
  const by = new Map<number, any[]>()
  shown.value.forEach(x => { const k = modOf(x.m) || 99; by.set(k, [...(by.get(k) || []), x]) })
  return [...by.keys()].sort((a, b) => a - b).map(k => ({ key: String(k), label: k === 99 ? 'More to explore' : `Module ${k}: ${MODULE_NAMES[k]}`, n: k, items: by.get(k)!
    .sort((a, b) => MODULE_LIBRARY[k] ? MODULE_LIBRARY[k].indexOf((a.m.title ?? '').trim().toLowerCase()) - MODULE_LIBRARY[k].indexOf((b.m.title ?? '').trim().toLowerCase()) : 0) }))
})
const Link = resolveComponent('NuxtLink')
const tab = ref<'track' | 'tests'>('track')
const placing = ref(false)
const root = ref<HTMLElement>(); useReveal(root, () => [tab.value, lib.status.value])
const open = ref<string | null>(null)
const nextIdx = computed(() => lib.data.value.findIndex((m: any, i: number) => !m.completed && !skipped(i) && unlocked(i)))
const doneIn = (m: any) => required(m).filter((r: any) => r.my_done).length
</script>

<template>
  <div ref="root">
    <HubHead v-if="club" eyebrow="Learn more" title="Go deeper" lede="Optional videos and readings to go further than the Club class. Nothing here is required and nothing is locked: pick what helps.">
      <NuxtLink to="/class" class="btn btn-line">Back to the Club class</NuxtLink>
    </HubHead>
    <HubHead v-else eyebrow="Learn" title="Founder basics" lede="Step by step, from a problem worth solving to a pitch. Each module opens when you finish the one before.">
      <button class="btn btn-ink" @click="placing = true">{{ level ? 'Retake level check' : 'Find my level' }}</button>
    </HubHead>

    <!-- You: level, points, progress -->
    <section v-if="!club" class="mb-6 grid gap-3 md:grid-cols-3">
      <div class="card flex items-center gap-4 p-5">
        <span v-if="level" class="chip text-sm" :class="LEVEL_TONE[level]">{{ LEVEL_LABEL[level] }}</span>
        <span v-else class="chip bg-paper text-sm">No level yet</span>
        <p class="text-sm text-ink/60">{{ level ? (placement?.placed === placement?.chosen ? 'Level confirmed by your check.' : `Placed here from your ${LEVEL_LABEL[placement!.chosen]} check.`) : 'Take the 2-minute check to start at the right place.' }}</p>
      </div>
      <div class="card p-5"><p class="text-[11px] font-medium uppercase tracking-[.14em] text-ink/40">Learning points</p><p class="mt-1 text-3xl font-semibold tracking-tight">{{ points }}</p><p class="text-xs text-ink/50">+{{ POINTS.lesson }} a lesson · +{{ POINTS.module }} a module · +{{ POINTS.track }} the track</p></div>
      <div class="card p-5"><p class="text-[11px] font-medium uppercase tracking-[.14em] text-ink/40">Track</p><p class="mt-1 text-3xl font-semibold tracking-tight">{{ doneCount }}<span class="text-lg text-ink/40"> / {{ lib.data.value.length }}</span></p><p class="text-xs text-ink/50">modules complete</p></div>
    </section>

    <div class="mb-6 tabs" role="tablist">
      <button role="tab" class="tab" :aria-selected="tab === 'track'" @click="tab = 'track'">{{ club ? 'Videos and readings' : 'Modules' }}</button>
      <button role="tab" class="tab" :aria-selected="tab === 'tests'" @click="tab = 'tests'">Founder tests</button>
    </div>

    <div v-if="tab === 'tests'" class="grid gap-4 md:grid-cols-2">
      <article v-for="t in founderTests" :key="t.name" data-r class="card p-6">
        <p class="text-[11px] font-medium uppercase tracking-[.14em] text-ink/40">{{ t.by ?? 'Founder test' }}</p>
        <h2 class="mt-2 text-2xl font-semibold tracking-tight">{{ t.name }}</h2>
        <p class="mt-1 font-hand text-2xl leading-tight text-deep">{{ t.question }}</p>
        <button class="mt-4 flex w-full items-center justify-between rounded-xl bg-paper px-4 py-3 text-sm font-medium" :aria-expanded="open === t.name" @click="open = open === t.name ? null : t.name">How to run it <HubIcon name="plus" :size="16" class="transition-transform duration-300" :class="open === t.name && 'rotate-45'" /></button>
        <div class="grid transition-[grid-template-rows] duration-500" :class="open === t.name ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'"><div class="overflow-hidden"><p class="px-1 pt-3 text-sm text-ink/65">{{ t.how }}</p><p class="mt-3 rounded-xl bg-mint/60 p-3 text-sm"><span class="font-medium">Passing looks like:</span> {{ t.pass }}</p></div></div>
      </article>
    </div>

    <HubState skeleton="list" v-else :status="lib.status.value" :error="lib.error.value" :empty="!lib.data.value.length" empty-text="No modules yet." :rows="4" @retry="lib.refresh()">
      <p v-if="stage && matched.length" class="mb-4 flex flex-wrap items-center gap-2 text-sm text-ink/60">Showing what goes with <b>{{ stageLabel }}</b>.
        <button class="font-medium text-deep underline underline-offset-4" @click="router.replace({ query: {} })">Show everything</button></p>
      <section v-for="g in groups" :key="g.key" class="mb-8 last:mb-0">
      <div v-if="g.label" class="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 class="text-lg font-semibold tracking-tight">{{ g.label }}</h2>
        <NuxtLink v-if="g.n && g.n !== 99" to="/class" class="text-sm font-medium text-deep underline underline-offset-4">Back to the Club class</NuxtLink>
      </div>
      <ol class="relative space-y-3 pl-10 before:absolute before:inset-y-4 before:left-[15px] before:w-px before:bg-ink/15">
        <li v-for="{ m, i } in g.items" :key="m.id" data-r class="relative">
          <span class="absolute -left-10 top-6 grid size-8 place-items-center rounded-full ring-4 ring-paper" :class="m.completed ? 'bg-brand' : skipped(i) ? 'bg-sky' : unlocked(i) ? 'bg-ink text-white' : 'bg-white text-ink/35'">
            <HubIcon :name="m.completed ? 'check' : unlocked(i) ? 'arrow' : 'lock'" :size="14" />
          </span>
          <component :is="unlocked(i) ? Link : 'div'" :to="unlocked(i) ? `/learn/${m.id}` : undefined" class="card group flex flex-wrap items-center gap-4 p-5 transition" :class="unlocked(i) ? 'hover:-translate-y-0.5' : 'opacity-60'">
            <div class="min-w-0 flex-1">
              <p class="text-[11px] font-medium uppercase tracking-[.14em] text-ink/40"><template v-if="club">Optional</template><template v-else>Module {{ m.moduleNumber }}<template v-if="i === nextIdx"> · Up next</template></template></p>
              <h3 class="mt-1 text-[22px] font-semibold leading-tight tracking-[-0.02em]">{{ m.title }}</h3>
              <p class="mt-1 line-clamp-2 text-sm text-ink/55">{{ m.description }}</p>
            </div>
            <div class="text-right text-sm">
              <span v-if="m.completed" class="chip bg-brand">Complete</span>
              <span v-else-if="skipped(i)" class="chip bg-sky">Skipped by your level</span>
              <span v-else-if="!unlocked(i)" class="chip bg-paper">Finish module {{ lib.data.value[i - 1].moduleNumber }} first</span>
              <span v-else class="text-ink/55">{{ doneIn(m) }} of {{ required(m).length }} lessons</span>
            </div>
          </component>
        </li>
      </ol>
      </section>
    </HubState>
    <HubPlacement v-model="placing" />
  </div>
</template>
