<script setup lang="ts">
const inv = useHubData('investors', () => api('investors').then(r => r.data), [] as any[])
const q = ref(''); const stage = ref('all')
const label: Record<string, string> = { 'pre-seed': 'Pre-seed', seed: 'Seed', 'series-a': 'Series A', angel: 'Angel' }
const chips = computed(() => [{ value: 'all', label: 'All', n: inv.data.value.length }, ...Object.entries(label).map(([v, l]) => ({ value: v, label: l, n: inv.data.value.filter((i: any) => i.stages?.includes(v)).length }))])
const list = computed(() => inv.data.value.filter((i: any) => (stage.value === 'all' || i.stages?.includes(stage.value)) && (!q.value || `${i.name} ${i.focus} ${i.description}`.toLowerCase().includes(q.value.toLowerCase()))))
const root = ref<HTMLElement>(); useReveal(root, () => inv.status.value)
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Investor network" title="Who’s backing African founders" lede="Funds and angels investing in early-stage African startups. Filter by stage to see who fits where you are." />
    <HubFilterBar v-model:q="q" v-model:active="stage" :chips="chips" placeholder="Search investors, sectors, focus" :count="list.length" :noun="list.length === 1 ? 'investor' : 'investors'" />
    <HubState :status="inv.status.value" :error="inv.error.value" :empty="!list.length" empty-text="No investors match that search or filter." @retry="inv.refresh()">
      <TransitionGroup tag="div" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" move-class="transition duration-500 ease-[cubic-bezier(.22,1,.36,1)]" enter-from-class="opacity-0 scale-95" enter-active-class="transition duration-500" leave-active-class="hidden">
        <article v-for="i in list" :key="i.name" data-r class="card flex flex-col p-5">
          <div class="flex items-center gap-3"><HubAvatar :initials="initialsOf(i.name)" :hue="hueOf(i.name)" /><div class="min-w-0"><h2 class="truncate font-semibold">{{ i.name }}</h2><p class="text-xs text-ink/50">{{ i.type }}</p></div></div>
          <p class="mt-3 text-xs font-medium text-deep">{{ i.focus }}</p>
          <p class="mt-2 flex-1 text-sm text-ink/60">{{ i.description }}</p>
          <div class="mt-4 flex flex-wrap items-center gap-1.5"><span v-for="st in i.stages" :key="st" class="chip">{{ label[st] ?? st }}</span>
            <a v-if="i.url" :href="i.url" target="_blank" rel="noopener" class="ml-auto text-sm text-ink/55 hover:text-ink">Source →</a></div>
        </article>
      </TransitionGroup>
    </HubState>
  </div>
</template>
