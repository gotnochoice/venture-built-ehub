<script setup lang="ts">
const toast = useToast()
const tl = useHubData('tools', () => api('tools').then(r => r.data), [] as any[])
const CAT: Record<string, string> = { no_code: 'No-code', marketing: 'Marketing', productivity: 'Productivity', design: 'Design', ai: 'AI', hosting: 'Hosting', data: 'Data', payments: 'Payments', code: 'Code' }
const PRICE: Record<string, string> = { free: 'Free', freemium: 'Free tier', paid: 'Paid' }
const q = ref(''); const cat = ref('all'); const price = ref('any')
// Counts follow the price filter and the search, so a category with nothing in it shows 0.
const base = computed(() => tl.data.value.filter((t: any) => (price.value === 'any' || (price.value === 'student' ? t.student_deal : t.price === price.value)) && (!q.value || `${t.name} ${t.summary}`.toLowerCase().includes(q.value.toLowerCase()))))
const chips = computed(() => [{ value: 'all', label: 'All', n: base.value.length }, ...[...new Set(tl.data.value.map((t: any) => t.category))].map((v: any) => ({ value: v, label: CAT[v] ?? v, n: base.value.filter((t: any) => t.category === v).length }))])
const list = computed(() => base.value.filter((t: any) => cat.value === 'all' || t.category === cat.value))
const suggest = ref(false); const form = reactive({ name: '', link: '', summary: '', category: 'productivity', price: 'freemium' })
async function send() {
  try { await api('tools', { method: 'POST', body: { action: 'suggest', ...form } }); suggest.value = false; toast(`Thanks, the team will look at ${form.name}`); Object.assign(form, { name: '', link: '', summary: '' }) } catch (e: any) { toast(e.message) }
}
const root = ref<HTMLElement>(); useReveal(root, () => tl.status.value)
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Build tools" title="Tools that get you to a first version" lede="Most have a free tier or a student deal. Use your school email where it says so.">
      <button class="btn btn-ink" @click="suggest = true"><HubIcon name="plus" :size="16" /> Suggest a tool</button>
    </HubHead>
    <HubFilterBar v-model:q="q" v-model:active="cat" :chips="chips" placeholder="Search tools" :count="list.length" noun="tools">
      <select v-model="price" class="h-10 rounded-full bg-white px-4 text-sm shadow-[0_0_0_1px_rgb(10_31_20/.08)] outline-none" aria-label="Price">
        <option value="any">Any price</option><option value="free">Free</option><option value="freemium">Free tier</option><option value="paid">Paid</option><option value="student">Student deal</option>
      </select>
    </HubFilterBar>
    <HubState :status="tl.status.value" :error="tl.error.value" :empty="!list.length" empty-text="No tools match." @retry="tl.refresh()">
      <TransitionGroup tag="div" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" move-class="transition duration-500 ease-[cubic-bezier(.22,1,.36,1)]" enter-from-class="opacity-0 scale-95" enter-active-class="transition duration-500" leave-active-class="hidden">
        <a v-for="t in list" :key="t.id" data-r :href="t.link" target="_blank" rel="noopener" class="card group flex flex-col p-5 transition hover:-translate-y-0.5">
          <div class="flex items-center gap-2"><span class="label-mono text-ink/45">{{ CAT[t.category] ?? t.category }}</span><span class="chip ml-auto" :class="t.price === 'paid' ? 'bg-coral/40' : 'bg-mint'">{{ PRICE[t.price] ?? t.price }}</span><span v-if="t.student_deal" class="chip bg-sand">Student deal</span></div>
          <h2 class="mt-4 text-2xl font-semibold tracking-tight">{{ t.name }}</h2>
          <p class="mt-1 flex-1 text-sm text-ink/60">{{ t.summary }}</p>
          <p v-if="t.price_note" class="mt-3 rounded-xl bg-sand/40 p-3 text-xs">{{ t.price_note }}</p>
          <span class="mt-4 inline-flex items-center gap-1 text-sm font-medium">Open {{ t.name }} <HubIcon name="arrow-up" :size="14" class="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" /></span>
        </a>
      </TransitionGroup>
    </HubState>
    <HubModal v-model="suggest" title="Suggest a tool">
      <form class="space-y-3" @submit.prevent="send">
        <input v-model="form.name" required class="field" placeholder="Tool name">
        <input v-model="form.link" required class="field" type="url" placeholder="Website">
        <textarea v-model="form.summary" required class="field resize-none" rows="3" placeholder="What is it good for?" />
        <div class="grid grid-cols-2 gap-2">
          <select v-model="form.category" class="field"><option v-for="(l, v) in CAT" :key="v" :value="v">{{ l }}</option></select>
          <select v-model="form.price" class="field"><option v-for="(l, v) in PRICE" :key="v" :value="v">{{ l }}</option></select>
        </div>
        <button class="btn btn-ink w-full">Send suggestion</button>
      </form>
    </HubModal>
  </div>
</template>
