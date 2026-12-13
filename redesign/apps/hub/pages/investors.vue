<script setup lang="ts">
import data from '@vb/content/investors'
const q = ref(''); const stage = ref('all')
const n = (v: string) => v === 'all' ? data.investors.length : data.investors.filter(i => i.stages.includes(v as any)).length
const chips = data.filters.map(f => ({ value: f.value, label: f.label === 'All Stages' ? 'All' : f.label, n: n(f.value) }))
const list = computed(() => data.investors.filter(i => (stage.value === 'all' || i.stages.includes(stage.value as any)) && (!q.value || `${i.name} ${i.searchKeywords} ${i.focus}`.toLowerCase().includes(q.value.toLowerCase()))))
const root = ref<HTMLElement>(); useReveal(root)
const label: Record<string, string> = { 'pre-seed': 'Pre-seed', seed: 'Seed', 'series-a': 'Series A', angel: 'Angel' }
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Investor network" :title="data.hero.title" :lede="data.hero.subtitle" />
    <HubFilterBar v-model:q="q" v-model:active="stage" :chips="chips" :placeholder="data.search.placeholder" :count="list.length" :noun="list.length === 1 ? 'investor' : 'investors'" />
    <TransitionGroup tag="div" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" move-class="transition duration-500 ease-[cubic-bezier(.22,1,.36,1)]" enter-from-class="opacity-0 scale-95" enter-active-class="transition duration-500" leave-active-class="hidden">
      <article v-for="i in list" :key="i.name" data-r class="card flex flex-col p-5">
        <div class="flex items-center gap-3"><HubAvatar :initials="i.initials" hue="bg-mint" /><div class="min-w-0"><h2 class="truncate font-semibold">{{ i.name }}</h2><p class="text-xs text-ink/50">{{ i.type }}</p></div></div>
        <p class="mt-3 text-xs font-medium text-deep">{{ i.focus }}</p>
        <p class="mt-2 flex-1 text-sm text-ink/60">{{ i.blurb }}</p>
        <div class="mt-4 flex flex-wrap items-center gap-1.5"><span v-for="st in i.stages" :key="st" class="chip">{{ label[st] }}</span>
          <a :href="i.readMoreHref" target="_blank" rel="noopener" class="ml-auto text-sm text-ink/55 hover:text-ink">Source →</a></div>
      </article>
    </TransitionGroup>
    <p v-if="!list.length" class="rounded-2xl bg-white p-8 text-center text-ink/55">{{ data.emptyState }}</p>
  </div>
</template>
