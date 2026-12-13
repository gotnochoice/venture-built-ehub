<script setup lang="ts">
import { modules, stages, libraryCounts, founderTests } from '~/data/resources'
const tab = ref<'all' | 'videos' | 'materials' | 'tests'>('all')
const q = ref('')
const tabs = [{ v: 'all', l: 'All', n: libraryCounts.all }, { v: 'videos', l: 'Videos', n: libraryCounts.videos }, { v: 'materials', l: 'Materials', n: libraryCounts.materials }, { v: 'tests', l: 'Founder tests', n: libraryCounts.tests }] as const
const shown = computed(() => modules.filter(m => m.title.toLowerCase().includes(q.value.toLowerCase())))
const open = ref<string | null>(null)
const root = ref<HTMLElement>(); useReveal(root, [tab, q])
const tint = ['bg-mint', 'bg-sky', 'bg-sand', 'bg-lime', 'bg-coral/50', 'bg-sage', 'bg-steel']
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Resources" title="The founder library" lede="Videos, reading and tests, ordered the way you will need them: from how startups work to raising money.">
      <label class="flex h-10 w-64 items-center gap-2 rounded-full bg-white px-4 text-sm shadow-[0_0_0_1px_rgb(10_31_20/.08)]"><HubIcon name="search" :size="16" class="text-ink/40" /><input v-model="q" class="min-w-0 flex-1 bg-transparent outline-none" placeholder="Search the library"></label>
    </HubHead>
    <div class="tabs mb-8 flex-wrap" role="tablist">
      <button v-for="t in tabs" :key="t.v" role="tab" class="tab" :aria-selected="tab === t.v" @click="tab = t.v">{{ t.l }} <span class="opacity-50">{{ t.n }}</span></button>
    </div>

    <div v-if="tab === 'tests'" class="grid gap-4 md:grid-cols-2">
      <article v-for="t in founderTests" :key="t.name" data-r class="card p-6">
        <p class="label-mono text-ink/45">{{ t.by ?? 'Founder test' }}</p>
        <h2 class="mt-2 text-2xl font-semibold tracking-tight">{{ t.name }}</h2>
        <p class="mt-1 font-hand text-2xl leading-tight text-deep">{{ t.question }}</p>
        <button class="mt-4 flex w-full items-center justify-between rounded-xl bg-paper px-4 py-3 text-sm font-medium" :aria-expanded="open === t.name" @click="open = open === t.name ? null : t.name">
          How to run it <HubIcon name="plus" :size="16" class="transition-transform duration-300" :class="open === t.name && 'rotate-45'" />
        </button>
        <div class="grid transition-[grid-template-rows] duration-500 ease-[cubic-bezier(.22,1,.36,1)]" :class="open === t.name ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'">
          <div class="overflow-hidden"><p class="px-1 pt-3 text-sm text-ink/65">{{ t.how }}</p><p class="mt-3 rounded-xl bg-mint/60 p-3 text-sm"><span class="font-medium">Passing looks like:</span> {{ t.pass }}</p></div>
        </div>
      </article>
    </div>

    <template v-else>
      <section v-for="(st, si) in stages" v-show="shown.some(m => m.stage === st)" :key="st" class="mb-10">
        <div class="mb-3 flex items-baseline gap-3"><span class="label-mono text-brand">0{{ si + 1 }}</span><h2 class="text-lg font-semibold">{{ st }}</h2></div>
        <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <NuxtLink v-for="m in shown.filter(m => m.stage === st)" :key="m.slug" data-r :to="`/resources/${m.slug}`" class="card group relative overflow-hidden p-5 transition hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-18px_rgb(10_31_20/.35)]">
            <span class="absolute -right-6 -top-6 size-24 rounded-full transition-transform duration-500 group-hover:scale-[1.6]" :class="tint[si]" />
            <span class="relative label-mono text-ink/50">{{ m.count }} items</span>
            <h3 class="relative mt-8 max-w-[14rem] text-lg font-semibold leading-snug">{{ m.title }}</h3>
            <span class="relative mt-3 inline-flex items-center gap-1 text-sm text-ink/55 group-hover:text-ink">Open <HubIcon name="arrow" :size="14" class="transition-transform group-hover:translate-x-1" /></span>
          </NuxtLink>
        </div>
      </section>
      <p v-if="!shown.length" class="rounded-2xl bg-white p-8 text-center text-ink/55">Nothing matches “{{ q }}”.</p>
    </template>
  </div>
</template>
