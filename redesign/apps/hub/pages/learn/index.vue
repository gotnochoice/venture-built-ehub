<script setup lang="ts">
import { founderTests } from '~/data/resources'
const { lib, placement, level, unlocked, skipped, required, points, doneCount } = useLearning()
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
    <HubHead eyebrow="Learn" title="The Club track" lede="Step by step, from a problem worth solving to a pitch. Each module opens when you finish the one before.">
      <button class="btn btn-ink" @click="placing = true">{{ level ? 'Retake level check' : 'Find my level' }}</button>
    </HubHead>

    <!-- You: level, points, progress -->
    <section class="mb-6 grid gap-3 md:grid-cols-3">
      <div class="card flex items-center gap-4 p-5">
        <span v-if="level" class="chip text-sm" :class="LEVEL_TONE[level]">{{ LEVEL_LABEL[level] }}</span>
        <span v-else class="chip bg-paper text-sm">No level yet</span>
        <p class="text-sm text-ink/60">{{ level ? (placement?.placed === placement?.chosen ? 'Level confirmed by your check.' : `Placed here from your ${LEVEL_LABEL[placement!.chosen]} check.`) : 'Take the 2-minute check to start at the right place.' }}</p>
      </div>
      <div class="card p-5"><p class="text-[11px] font-medium uppercase tracking-[.14em] text-ink/40">Learning points</p><p class="mt-1 text-3xl font-semibold tracking-tight">{{ points }}</p><p class="text-xs text-ink/50">+{{ POINTS.lesson }} a lesson · +{{ POINTS.module }} a module · +{{ POINTS.track }} the track</p></div>
      <div class="card p-5"><p class="text-[11px] font-medium uppercase tracking-[.14em] text-ink/40">Track</p><p class="mt-1 text-3xl font-semibold tracking-tight">{{ doneCount }}<span class="text-lg text-ink/40"> / {{ lib.data.value.length }}</span></p><p class="text-xs text-ink/50">modules complete</p></div>
    </section>

    <div class="mb-6 tabs" role="tablist">
      <button role="tab" class="tab" :aria-selected="tab === 'track'" @click="tab = 'track'">Modules</button>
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
      <ol class="relative space-y-3 pl-10 before:absolute before:inset-y-4 before:left-[15px] before:w-px before:bg-ink/15">
        <li v-for="(m, i) in lib.data.value" :key="m.id" data-r class="relative">
          <span class="absolute -left-10 top-6 grid size-8 place-items-center rounded-full ring-4 ring-paper" :class="m.completed ? 'bg-brand' : skipped(i) ? 'bg-sky' : unlocked(i) ? 'bg-ink text-white' : 'bg-white text-ink/35'">
            <HubIcon :name="m.completed ? 'check' : unlocked(i) ? 'arrow' : 'lock'" :size="14" />
          </span>
          <component :is="unlocked(i) ? Link : 'div'" :to="unlocked(i) ? `/learn/${m.id}` : undefined" class="card group flex flex-wrap items-center gap-4 p-5 transition" :class="unlocked(i) ? 'hover:-translate-y-0.5' : 'opacity-60'">
            <div class="min-w-0 flex-1">
              <p class="text-[11px] font-medium uppercase tracking-[.14em] text-ink/40">Module {{ m.moduleNumber }}<template v-if="i === nextIdx"> · Up next</template></p>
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
    </HubState>
    <HubPlacement v-model="placing" />
  </div>
</template>
