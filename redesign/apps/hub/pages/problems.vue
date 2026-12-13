<script setup lang="ts">
import data from '@vb/content/problems'
const { s, toggle } = useHub(); const toast = useToast()
const q = ref(''); const sector = ref('all')
const chips = data.filters.map(f => ({ value: f.value, label: f.label === 'All Sectors' ? 'All' : f.label, n: f.value === 'all' ? data.problems.length : data.problems.filter(p => p.sector === f.value).length }))
const list = computed(() => data.problems.filter(p => (sector.value === 'all' || p.sector === sector.value) && (!q.value || `${p.title} ${p.searchKeywords} ${p.affected}`.toLowerCase().includes(q.value.toLowerCase()))))
// Sample interest counts until members' picks come from the API.
const base = (t: string) => (t.length * 7) % 9 + 2
const root = ref<HTMLElement>(); useReveal(root)
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Problems to solve" :title="data.hero.title" :lede="data.hero.subtitle" />
    <HubFilterBar v-model:q="q" v-model:active="sector" :chips="chips" :placeholder="data.search.placeholder" :count="list.length" :noun="list.length === 1 ? 'problem' : 'problems'" />
    <TransitionGroup tag="div" class="grid gap-3 lg:grid-cols-2" move-class="transition duration-500 ease-[cubic-bezier(.22,1,.36,1)]" enter-from-class="opacity-0 scale-95" enter-active-class="transition duration-500" leave-active-class="hidden">
      <article v-for="p in list" :key="p.title" data-r class="card flex flex-col p-6">
        <div class="flex items-center gap-2"><span class="chip bg-mint">{{ p.sectorLabel }}</span><span class="text-xs text-ink/45">Raised by Venture Built research</span></div>
        <h2 class="mt-3 text-xl font-semibold leading-snug tracking-tight">{{ p.title }}</h2>
        <p class="mt-2 flex-1 text-sm text-ink/60">{{ p.stats }}</p>
        <p class="mt-3 rounded-xl bg-paper p-3 text-sm"><span class="label-mono mr-2 text-ink/45">Who’s affected</span>{{ p.affected }}</p>
        <div class="mt-4 flex items-center gap-3">
          <button class="btn btn-sm" :class="s.interested.includes(p.title) ? 'btn-brand' : 'btn-ink'" @click="toast(toggle('interested', p.title) ? 'Marked as interested' : 'Removed')">{{ s.interested.includes(p.title) ? 'Interested ✓' : 'I’m interested' }}</button>
          <span class="text-xs text-ink/50">{{ base(p.title) + (s.interested.includes(p.title) ? 1 : 0) }} members interested</span>
        </div>
      </article>
    </TransitionGroup>
    <p v-if="!list.length" class="rounded-2xl bg-white p-8 text-center text-ink/55">{{ data.emptyState }}</p>
  </div>
</template>
