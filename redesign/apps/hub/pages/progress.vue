<script setup lang="ts">
// Club members get their own progress page (components/ClubProgress.vue); the Cohort keeps its weeks.
const { user } = useAuth()
const cohort = useCohort()
const { data: c, currentWeek, totalWeeks, done, inCohort } = cohort
const root = ref<HTMLElement>(); useReveal(root, () => cohort.status.value)
const total = computed(() => c.value.assignments.length || 1)
const handed = computed(() => c.value.assignments.filter(done).length)
const pct = computed(() => Math.round(handed.value / total.value * 100))
const ring = ref<SVGCircleElement>()
watch(pct, async p => {
  await nextTick(); if (!ring.value) return
  const { gsap } = await import('gsap')
  gsap.fromTo(ring.value, { strokeDashoffset: 302 }, { strokeDashoffset: 302 - 302 * p / 100, duration: 1.6, ease: 'expo.out' })
}, { immediate: true })
const status = (w: { week_number: number; items_total: number; items_done: number }) =>
  w.items_total && w.items_done >= w.items_total ? 'Done' : w.week_number === currentWeek.value ? 'This week' : w.week_number < currentWeek.value ? (w.items_total ? 'Missing' : 'Done') : 'Coming up'
const tasks = (n: number) => c.value.assignments.filter(a => a.week_number === n)
</script>

<template>
  <ClubProgress v-if="user?.role === 'club_member'" />
  <div v-else ref="root">
    <HubHead eyebrow="Progress" :title="`Your ${totalWeeks} weeks`" lede="Every hand-in counts. Mentors review them before the next session." />
    <HubState :status="cohort.status.value" :error="cohort.error.value" :empty="!inCohort" empty-text="Progress tracking starts when you join a Cohort." @retry="cohort.refresh()">
      <div class="grid gap-4 lg:grid-cols-[320px_1fr]">
        <section data-r class="card flex flex-col items-center p-8 text-center lg:sticky lg:top-8 lg:self-start">
          <div class="relative grid place-items-center">
            <svg viewBox="0 0 110 110" class="size-48 -rotate-90"><circle cx="55" cy="55" r="48" fill="none" stroke="var(--color-paper)" stroke-width="9" /><circle ref="ring" cx="55" cy="55" r="48" fill="none" stroke="var(--color-brand)" stroke-width="9" stroke-linecap="round" stroke-dasharray="302" stroke-dashoffset="302" /></svg>
            <p class="absolute text-4xl font-semibold">{{ pct }}%</p>
          </div>
          <p class="mt-4 font-medium">{{ handed }} of {{ c.assignments.length }} handed in</p>
          <p class="mt-1 text-sm text-ink/55">Hand in before each session to keep your streak.</p>
        </section>
        <ol class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <li v-for="w in c.weeks" :key="w.id" data-r class="card relative overflow-hidden p-5" :class="status(w) === 'Coming up' && 'opacity-60'">
            <div class="flex items-center justify-between">
              <span class="text-4xl font-semibold tracking-tight" :class="status(w) === 'Done' ? 'text-brand' : 'text-ink/15'">{{ pad2(w.week_number) }}</span>
              <span class="chip" :class="{ 'bg-mint': status(w) === 'Done', 'bg-ink text-white': status(w) === 'This week', 'bg-coral/40': status(w) === 'Missing' }">{{ status(w) }}</span>
            </div>
            <p class="mt-3 text-sm font-medium leading-snug">{{ w.title }}</p>
            <ul class="mt-2 space-y-1">
              <li v-for="a in tasks(w.week_number)" :key="a.id" class="flex items-center gap-1.5 text-xs" :class="done(a) ? 'text-deep' : 'text-ink/50'"><HubIcon :name="done(a) ? 'check' : 'doc'" :size="12" />{{ a.title }}</li>
            </ul>
            <NuxtLink :to="`/curriculum?week=${w.week_number}&tab=assignment`" class="absolute inset-0" :aria-label="`Open week ${w.week_number}`" />
          </li>
        </ol>
      </div>
    </HubState>
  </div>
</template>
