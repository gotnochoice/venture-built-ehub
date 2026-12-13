<script setup lang="ts">
const toast = useToast()
const pr = useHubData('problems', () => api('problems').then(r => r.data), [] as any[])
const q = ref(''); const sector = ref('all')
const SECT: Record<string, string> = { fintech: 'Fintech', agriculture: 'Agriculture', healthcare: 'Healthcare', education: 'Education', logistics: 'Logistics', energy: 'Energy' }
const base = computed(() => pr.data.value.filter((p: any) => !q.value || `${p.title} ${p.description} ${p.affected}`.toLowerCase().includes(q.value.toLowerCase())))
const chips = computed(() => [{ value: 'all', label: 'All', n: base.value.length }, ...[...new Set(pr.data.value.map((p: any) => p.sector))].map((v: any) => ({ value: v, label: SECT[v] ?? v, n: base.value.filter((p: any) => p.sector === v).length }))])
const list = computed(() => pr.data.value.filter((p: any) => (sector.value === 'all' || p.sector === sector.value) && (!q.value || `${p.title} ${p.description} ${p.affected}`.toLowerCase().includes(q.value.toLowerCase()))))
const root = ref<HTMLElement>(); useReveal(root, () => pr.status.value)
async function interest(p: any) {
  try { const r = await api('problems', { method: 'POST', body: { action: 'interest', id: p.id, interested: !p.interested } }); p.interested = r.interested; p.interest_count = r.interest_count; toast(r.interested ? 'Marked as interested' : 'Removed') } catch (e: any) { toast(e.message) }
}
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Problems to solve" title="Real problems worth building around" lede="Researched, sourced problems across Africa. Pick one, go deep, and see who else is on it." />
    <HubFilterBar v-model:q="q" v-model:active="sector" :chips="chips" placeholder="Search problems, sectors, who’s affected" :count="list.length" :noun="list.length === 1 ? 'problem' : 'problems'" />
    <HubState :status="pr.status.value" :error="pr.error.value" :empty="!list.length" empty-text="No problems match that search or filter." @retry="pr.refresh()">
      <TransitionGroup tag="div" class="grid gap-3 lg:grid-cols-2" move-class="transition duration-500 ease-[cubic-bezier(.22,1,.36,1)]" enter-from-class="opacity-0 scale-95" enter-active-class="transition duration-500" leave-active-class="hidden">
        <article v-for="p in list" :key="p.id" data-r class="card flex flex-col p-6">
          <div class="flex items-center gap-2"><span class="chip bg-mint">{{ SECT[p.sector] ?? p.sector }}</span><span class="text-xs text-ink/45">Raised by {{ p.organisation || 'a member' }}</span></div>
          <h2 class="mt-3 text-xl font-semibold leading-snug tracking-tight">{{ p.title }}</h2>
          <p class="mt-2 flex-1 text-sm text-ink/60">{{ p.description }}</p>
          <p v-if="p.affected" class="mt-3 rounded-xl bg-paper p-3 text-sm"><span class="label-mono mr-2 text-ink/45">Who’s affected</span>{{ p.affected }}</p>
          <div class="mt-4 flex items-center gap-3">
            <button class="btn btn-sm" :class="p.interested ? 'btn-brand' : 'btn-ink'" @click="interest(p)">{{ p.interested ? 'Interested ✓' : 'I’m interested' }}</button>
            <span class="text-xs text-ink/50">{{ p.interest_count }} {{ p.interest_count === 1 ? 'member' : 'members' }} interested</span>
          </div>
        </article>
      </TransitionGroup>
    </HubState>
  </div>
</template>
