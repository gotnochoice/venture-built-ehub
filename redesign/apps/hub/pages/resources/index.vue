<script setup lang="ts">
import { founderTests } from '~/data/resources'
const lib = useHubData('learn', () => api('learn').then(r => r.data), [] as any[])
const tab = ref<'modules' | 'tests'>('modules')
const q = ref('')
const shown = computed(() => lib.data.value.filter((m: any) => `${m.title} ${m.description}`.toLowerCase().includes(q.value.toLowerCase())))
const items = computed(() => lib.data.value.reduce((a: number, m: any) => a + m.resources.length, 0))
const doneCount = computed(() => lib.data.value.filter((m: any) => m.completed).length)
const open = ref<string | null>(null)
const root = ref<HTMLElement>(); useReveal(root, () => [tab.value, q.value, lib.status.value])
const tint = ['bg-mint', 'bg-sky', 'bg-sand', 'bg-lime', 'bg-coral/50', 'bg-sage', 'bg-steel']
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Resources" title="The founder library" lede="Free, self-paced modules for every member, from how startups work to raising money.">
      <label class="flex h-10 w-64 items-center gap-2 rounded-full bg-white px-4 text-sm shadow-[0_0_0_1px_rgb(10_31_20/.08)]"><HubIcon name="search" :size="16" class="text-ink/40" /><input v-model="q" class="min-w-0 flex-1 bg-transparent outline-none" placeholder="Search the library"></label>
    </HubHead>
    <div class="mb-8 flex flex-wrap items-center gap-4">
      <div class="tabs" role="tablist">
        <button role="tab" class="tab" :aria-selected="tab === 'modules'" @click="tab = 'modules'">Modules <span class="opacity-50">{{ lib.data.value.length }}</span></button>
        <button role="tab" class="tab" :aria-selected="tab === 'tests'" @click="tab = 'tests'">Founder tests <span class="opacity-50">{{ founderTests.length }}</span></button>
      </div>
      <span v-if="lib.data.value.length" class="label-mono text-ink/45">{{ items }} items · {{ doneCount }} of {{ lib.data.value.length }} modules done</span>
    </div>

    <div v-if="tab === 'tests'" class="grid gap-4 md:grid-cols-2">
      <article v-for="t in founderTests" :key="t.name" data-r class="card p-6">
        <p class="text-[11px] font-medium uppercase tracking-[.14em] text-ink/40">{{ t.by ?? 'Founder test' }}</p>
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

    <HubState v-else :status="lib.status.value" :error="lib.error.value" :empty="!shown.length" :empty-text="q ? `Nothing matches “${q}”.` : 'No modules yet.'" @retry="lib.refresh()">
      <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <NuxtLink v-for="(m, i) in shown" :key="m.id" data-r :to="`/resources/${m.id}`" class="card group relative overflow-hidden p-5 transition hover:-translate-y-0.5">
          <span class="absolute -right-6 -top-6 size-24 rounded-full transition-transform duration-500 group-hover:scale-[1.6]" :class="tint[i % tint.length]" />
          <span class="relative flex items-center gap-2"><span class="text-[11px] font-medium uppercase tracking-[.14em] text-ink/40">Module {{ m.moduleNumber }}</span><span v-if="m.completed" class="chip bg-brand">Done</span></span>
          <h3 class="relative mt-6 max-w-[16rem] text-[22px] font-semibold leading-[1.15] tracking-[-0.02em]">{{ m.title }}</h3>
          <p class="relative mt-2 line-clamp-2 text-sm text-ink/55">{{ m.description }}</p>
          <p class="relative mt-3 text-xs text-ink/45">{{ m.resources.length }} {{ m.resources.length === 1 ? 'item' : 'items' }}</p>
          <span class="relative mt-3 inline-flex items-center gap-1 text-sm text-ink/55 group-hover:text-ink">Open <HubIcon name="arrow" :size="14" class="transition-transform group-hover:translate-x-1" /></span>
        </NuxtLink>
      </div>
    </HubState>
  </div>
</template>
