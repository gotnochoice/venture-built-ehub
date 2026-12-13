<script setup lang="ts">
import { opportunities, oppFilters } from '~/data/opportunities'
const toast = useToast()
const q = ref(''); const tag = ref('all'); const open = ref<string | null>(null)
const chips = oppFilters.map(f => ({ ...f, n: f.value === 'all' ? opportunities.length : opportunities.filter(o => o.tags.includes(f.value as any)).length }))
const list = computed(() => opportunities.filter(o => (tag.value === 'all' || o.tags.includes(tag.value as any)) && (!q.value || `${o.name} ${o.org} ${o.fit}`.toLowerCase().includes(q.value.toLowerCase()))))
const root = ref<HTMLElement>(); useReveal(root)
async function share(o: typeof opportunities[number]) {
  const url = /^https?:/.test(o.href) ? o.href : location.origin + o.href
  try { await navigator.clipboard.writeText(url) } catch {}
  toast('Link copied')
}
const tone: Record<string, string> = { Competition: 'bg-sand', Grant: 'bg-lime', Accelerator: 'bg-sky', Fellowship: 'bg-coral/50' }
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Opportunities" title="Funding, programmes and prizes" lede="Hand-picked for student founders. Check each programme’s own site for the current deadline before you apply." />
    <HubFilterBar v-model:q="q" v-model:active="tag" :chips="chips" placeholder="Search opportunities" :count="list.length" noun="open" />
    <TransitionGroup tag="div" class="grid gap-3 md:grid-cols-2" move-class="transition duration-500 ease-[cubic-bezier(.22,1,.36,1)]" enter-from-class="opacity-0 scale-95" enter-active-class="transition duration-500" leave-active-class="hidden">
      <article v-for="o in list" :key="o.id" data-r class="card flex flex-col p-6">
        <div class="flex items-center gap-2"><span class="chip" :class="tone[o.type]">{{ o.type }}</span><span class="ml-auto inline-flex items-center gap-1 text-xs text-ink/50"><HubIcon name="clock" :size="13" /> {{ o.deadline }}</span></div>
        <h2 class="mt-3 text-xl font-semibold tracking-tight">{{ o.name }}</h2>
        <p class="text-sm text-ink/50">{{ o.org }}</p>
        <dl class="mt-4 grid gap-2 text-sm sm:grid-cols-2">
          <div class="rounded-xl bg-mint/50 p-3"><dt class="label-mono text-ink/50">Fit for you</dt><dd class="mt-1">{{ o.fit }}</dd></div>
          <div class="rounded-xl bg-paper p-3"><dt class="label-mono text-ink/50">You get</dt><dd class="mt-1">{{ o.get }}</dd></div>
        </dl>
        <button class="mt-3 flex items-center justify-between text-sm font-medium" :aria-expanded="open === o.id" @click="open = open === o.id ? null : o.id">More details <HubIcon name="plus" :size="16" class="transition-transform duration-300" :class="open === o.id && 'rotate-45'" /></button>
        <div class="grid transition-[grid-template-rows] duration-500 ease-[cubic-bezier(.22,1,.36,1)]" :class="open === o.id ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'"><p class="overflow-hidden pt-2 text-sm text-ink/60">{{ o.details }}</p></div>
        <div class="mt-auto flex items-center gap-2 pt-5">
          <span class="inline-flex items-center gap-1 text-xs text-ink/50"><HubIcon name="pin" :size="13" /> {{ o.place }}</span>
          <button class="btn btn-sm btn-line ml-auto" @click="share(o)"><HubIcon name="share" :size="14" /> Share</button>
          <NuxtLink :to="o.href" :external="/^https?:/.test(o.href)" :target="/^https?:/.test(o.href) ? '_blank' : undefined" class="btn btn-sm btn-ink">Apply <HubIcon name="arrow-up" :size="14" /></NuxtLink>
        </div>
      </article>
    </TransitionGroup>
  </div>
</template>
