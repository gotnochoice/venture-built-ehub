<script setup lang="ts">
import { events } from '~/data/events'
const { s, toggle } = useHub(); const toast = useToast()
const tab = ref<'upcoming' | 'past'>('upcoming')
const list = computed(() => events.filter(e => tab.value === 'past' ? e.past : !e.past).sort((a, b) => (a.week ?? 99) - (b.week ?? 99)))
const root = ref<HTMLElement>(); useReveal(root, tab)
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Events & sessions" title="Where to be, and when" lede="Weekly cohort sessions plus open events anyone in the community can join.">
      <div class="tabs" role="tablist">
        <button v-for="t in (['upcoming', 'past'] as const)" :key="t" role="tab" class="tab capitalize" :aria-selected="tab === t" @click="tab = t">{{ t }}</button>
      </div>
    </HubHead>
    <ul class="space-y-3">
      <li v-for="e in list" :key="e.id + tab" data-r class="card group flex flex-wrap items-center gap-5 p-4 pr-5 transition hover:shadow-[0_0_0_1px_rgb(10_31_20/.18)] md:flex-nowrap">
        <div class="grid h-20 w-20 shrink-0 place-items-center rounded-2xl text-center transition-colors" :class="e.audience === 'Open to everyone' ? 'bg-sky' : 'bg-mint'">
          <div><p class="label-mono">{{ e.month }}</p><p class="text-3xl font-semibold leading-none">{{ e.day }}</p></div>
        </div>
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap gap-1.5"><span v-if="e.week" class="chip">Week {{ e.week }}</span><span class="chip" :class="e.audience === 'Open to everyone' ? 'bg-sky/60' : 'bg-mint/70'">{{ e.audience }}</span></div>
          <h3 class="mt-2 font-semibold leading-snug">{{ e.title }}</h3>
          <p class="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-ink/55"><span class="inline-flex items-center gap-1"><HubIcon name="clock" :size="14" />{{ e.time }}</span><span class="inline-flex items-center gap-1"><HubIcon name="pin" :size="14" />{{ e.place }}</span></p>
        </div>
        <span v-if="e.past" class="chip">{{ s.checkins.includes(e.id) ? 'Attended ✓' : 'Ended' }}</span>
        <button v-else class="btn shrink-0" :class="s.rsvp.includes(e.id) ? 'btn-brand' : 'btn-line'" @click="toast(toggle('rsvp', e.id) ? 'You’re going' : 'RSVP removed')">{{ s.rsvp.includes(e.id) ? 'Going ✓' : 'RSVP' }}</button>
      </li>
    </ul>
  </div>
</template>
