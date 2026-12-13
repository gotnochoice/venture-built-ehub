<script setup lang="ts">
import { announcements } from '~/data/people'
const { s } = useHub(); const toast = useToast()
const root = ref<HTMLElement>(); useReveal(root)
const votes = reactive<Record<string, number>>({ S: 6, M: 19, L: 14, XL: 7, XXL: 3 })
const total = computed(() => Object.values(votes).reduce((a, b) => a + b, 0))
function vote(o: string) { if (s.value.poll) votes[s.value.poll]--; s.value.poll = o; votes[o]++; toast('Vote saved') }
const tone: Record<string, string> = { 'New session': 'bg-sky', 'New assignment': 'bg-sand', 'Co-builders wanted': 'bg-lime', Poll: 'bg-coral/60' }
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Announcements" title="From the Venture Built team" />
    <div class="max-w-3xl space-y-4">
      <article v-for="a in announcements" :key="a.id" data-r class="card overflow-hidden">
        <div class="flex items-center gap-2 px-6 pt-5"><span class="chip" :class="tone[a.kind]">{{ a.kind }}</span><span class="text-xs text-ink/45">{{ a.when }}</span></div>
        <div class="px-6 pb-6 pt-3">
          <h2 class="text-xl font-semibold leading-snug tracking-tight">{{ a.title }}</h2>
          <p v-if="a.body" class="mt-1.5 text-[15px] text-ink/60">{{ a.body }}</p>
          <NuxtLink v-if="a.cta" :to="a.cta.to" class="btn btn-ink mt-4">{{ a.cta.label }} <HubIcon name="arrow" :size="16" /></NuxtLink>
          <div v-if="a.poll" class="mt-4 space-y-2">
            <button v-for="o in a.poll" :key="o" class="relative flex h-11 w-full items-center overflow-hidden rounded-xl bg-paper px-4 text-sm font-medium" @click="vote(o)">
              <span class="absolute inset-y-0 left-0 transition-[width] duration-700 ease-[cubic-bezier(.22,1,.36,1)]" :class="s.poll === o ? 'bg-brand/70' : 'bg-mint'" :style="{ width: s.poll ? `${votes[o] / total * 100}%` : '0%' }" />
              <span class="relative">{{ o }}</span>
              <span v-if="s.poll" class="relative ml-auto text-ink/60">{{ Math.round(votes[o] / total * 100) }}%</span>
            </button>
          </div>
        </div>
      </article>
    </div>
  </div>
</template>
