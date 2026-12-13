<script setup lang="ts">
import { tools } from '~/data/tools'
const toast = useToast()
const q = ref(''); const cat = ref('all'); const price = ref('any')
const cats = ['all', ...new Set(tools.map(t => t.category))]
const chips = cats.map(c => ({ value: c, label: c === 'all' ? 'All' : c, n: c === 'all' ? tools.length : tools.filter(t => t.category === c).length }))
const prices = ['any', 'Free', 'Free tier', 'Student deal', 'Paid']
const list = computed(() => tools.filter(t => (cat.value === 'all' || t.category === cat.value) && (price.value === 'any' || t.price === price.value) && (!q.value || `${t.name} ${t.line}`.toLowerCase().includes(q.value.toLowerCase()))))
const suggest = ref(false); const sName = ref('')
const root = ref<HTMLElement>(); useReveal(root)
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Build tools" title="Tools that get you to a first version" lede="Most have a free tier or a student deal. Use your school email where it says so.">
      <button class="btn btn-ink" @click="suggest = true"><HubIcon name="plus" :size="16" /> Suggest a tool</button>
    </HubHead>
    <HubFilterBar v-model:q="q" v-model:active="cat" :chips="chips" placeholder="Search tools" :count="list.length" noun="tools">
      <select v-model="price" class="h-10 rounded-full bg-white px-4 text-sm shadow-[0_0_0_1px_rgb(10_31_20/.08)] outline-none" aria-label="Price">
        <option v-for="p in prices" :key="p" :value="p">{{ p === 'any' ? 'Any price' : p }}</option>
      </select>
    </HubFilterBar>
    <TransitionGroup tag="div" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" move-class="transition duration-500 ease-[cubic-bezier(.22,1,.36,1)]" enter-from-class="opacity-0 scale-95" enter-active-class="transition duration-500" leave-active-class="hidden">
      <a v-for="t in list" :key="t.name" data-r :href="t.href" target="_blank" rel="noopener" class="card group flex flex-col p-5 transition hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-18px_rgb(10_31_20/.35)]">
        <div class="flex items-center gap-2"><span class="label-mono text-ink/45">{{ t.category }}</span><span class="chip ml-auto" :class="t.price === 'Paid' ? 'bg-coral/40' : t.price === 'Student deal' ? 'bg-sand' : 'bg-mint'">{{ t.price }}</span></div>
        <h2 class="mt-4 text-2xl font-semibold tracking-tight">{{ t.name }}</h2>
        <p class="mt-1 flex-1 text-sm text-ink/60">{{ t.line }}</p>
        <p v-if="t.deal" class="mt-3 rounded-xl bg-sand/40 p-3 text-xs">{{ t.deal }}</p>
        <span class="mt-4 inline-flex items-center gap-1 text-sm font-medium">Open {{ t.name }} <HubIcon name="arrow-up" :size="14" class="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" /></span>
      </a>
    </TransitionGroup>
    <HubModal v-model="suggest" title="Suggest a tool">
      <form class="space-y-3" @submit.prevent="suggest = false; toast(`Thanks, we’ll look at ${sName || 'it'}`); sName = ''">
        <input v-model="sName" required class="field" placeholder="Tool name">
        <input class="field" type="url" placeholder="Website">
        <textarea class="field resize-none" rows="3" placeholder="What did you use it for?" />
        <button class="btn btn-ink w-full">Send suggestion</button>
      </form>
    </HubModal>
  </div>
</template>
