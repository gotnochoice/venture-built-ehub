<script setup lang="ts">
// My progress for Club members: where you stand on the leaderboard, how far through the 9 modules you are, how your class
// tests are going, what to do next, this week's Builder Log points, and what is still waiting for the team to mark.
const cls = useHubData('club-class', () => api('assignments', { query: { class: 1 } }).then(r => r.data), null as any)
const board = useHubData('club-board', () => api('leaderboard').then(r => r.data), null as any)
const log = useHubData('builder-log', () => api('builder-log').then(r => r.data), [] as any[])
onMounted(() => { if (cls.status.value === 'ready') cls.refresh(); if (board.status.value === 'ready') board.refresh() })

const modules = computed<any[]>(() => cls.data.value?.modules ?? [])
const lessons = computed<any[]>(() => modules.value.flatMap(m => m.lessons))
const tasks = computed<any[]>(() => modules.value.flatMap(m => m.assignments))
const handed = (x: any) => ['done', 'submitted', 'sent_back'].includes(x.status)
const complete = (m: any) => m.total > 0 && m.done === m.total
const modulesDone = computed(() => modules.value.filter(complete).length)
const avg = (xs: number[]) => xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length * 10) / 10 : null
const testAvg = computed(() => avg(lessons.value.filter(l => l.score != null).map(l => Number(l.score))))
const writtenAvg = computed(() => avg(lessons.value.filter(l => l.mark != null).map(l => Number(l.mark))))
const next = computed(() => cls.data.value?.stats?.next ?? null)
const mine = computed(() => board.data.value?.mine ?? null)
const ranking = computed(() => !!board.data.value?.ranking)
const parts = computed<[string, number][]>(() => {
  const b = mine.value?.breakdown; if (!b) return []
  return [['Class tests', b.tests], ['Written answers', b.written], ['Assignments', b.assignments], ['Builder Log', b.log], ['Bonus', b.bonus]]
})

// Builder Log: 1 point an entry, up to 3 a week (weeks start on Monday, as on the leaderboard).
const weekStart = computed(() => { const d = new Date(); const day = (d.getDay() + 6) % 7; d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - day); return d })
const logThisWeek = computed(() => Math.min(3, (log.data.value ?? []).filter((e: any) => new Date(e.created_at) >= weekStart.value).length))

// Waiting for the team: written answers not marked yet, and assignments handed in but not marked.
const waitingWritten = computed(() => lessons.value.filter(l => handed(l) && l.mark == null))
const waitingTasks = computed(() => tasks.value.filter(t => t.status === 'submitted'))

const modState = (m: any) => complete(m) ? ['Complete', 'bg-mint'] : m.locked ? ['Locked', 'bg-paper text-ink/45'] : m.done ? ['In progress', 'bg-sand'] : ['Open', 'bg-sky/50']
const modTest = (m: any) => avg(m.lessons.filter((l: any) => l.score != null).map((l: any) => Number(l.score)))
const modWritten = (m: any) => { const xs = m.lessons.filter((l: any) => l.mark != null); return xs.length ? `${xs.reduce((a: number, l: any) => a + l.mark, 0)}/${xs.length * 5}` : '–' }
const modTask = (m: any) => !m.assignments.length ? 'None' : m.assignments.map((t: any) => t.mark != null ? `${t.mark}/10` : t.status === 'submitted' ? 'Waiting' : t.status === 'locked' ? '🔒' : 'To do').join(', ')
const openNext = () => next.value && navigateTo(next.value.kind === 'lesson' ? { path: '/class', query: { lesson: next.value.id } } : { path: '/curriculum', query: { week: next.value.weekNumber, tab: 'assignment' } })

const ring = ref<SVGCircleElement>()
const pct = computed(() => modules.value.length ? Math.round(modulesDone.value / modules.value.length * 100) : 0)
watch(pct, async p => {
  await nextTick(); if (!ring.value) return
  const { gsap } = await import('gsap')
  gsap.fromTo(ring.value, { strokeDashoffset: 302 }, { strokeDashoffset: 302 - 302 * p / 100, duration: 1.6, ease: 'expo.out' })
}, { immediate: true })
const root = ref<HTMLElement>(); useReveal(root, () => cls.status.value)
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Progress" title="Your Club progress" lede="Your points, your 9 modules and what to do next. Everything here is effort: show up, learn, build." />
    <HubState :status="cls.status.value" :error="cls.error.value" :empty="!cls.data.value" empty-text="Your progress shows here once you're in the Club class." @retry="cls.refresh()">
      <!-- The headline numbers -->
      <div class="grid gap-4 lg:grid-cols-3">
        <NuxtLink data-r to="/leaderboard" class="relative overflow-hidden rounded-[22px] bg-ink p-6 text-white transition hover:-translate-y-0.5">
          <div class="bg-grid-dark absolute inset-0 opacity-40" />
          <div class="relative">
            <p class="label-mono text-white/50">Club leaderboard</p>
            <p class="mt-3 text-5xl font-semibold tracking-tight">{{ mine?.score ?? 0 }}<span class="text-lg font-normal text-white/50"> points</span></p>
            <p class="mt-1 text-sm text-white/70"><template v-if="ranking && mine?.rank">#{{ mine.rank }} of {{ mine.of }}</template><template v-else-if="ranking">You're hidden from the board, but your points still count</template><template v-else>Ranking is off for now. Your points still count</template></p>
            <div v-if="parts.length" class="mt-4 flex flex-wrap gap-1.5"><span v-for="[l, n] in parts" :key="l" class="chip bg-white/10 text-white">{{ l }} {{ n }}</span></div>
          </div>
        </NuxtLink>
        <section data-r class="card flex items-center gap-5 p-6">
          <div class="relative grid shrink-0 place-items-center">
            <svg viewBox="0 0 110 110" class="size-28 -rotate-90"><circle cx="55" cy="55" r="48" fill="none" stroke="var(--color-paper)" stroke-width="10" /><circle ref="ring" cx="55" cy="55" r="48" fill="none" stroke="var(--color-brand)" stroke-width="10" stroke-linecap="round" stroke-dasharray="302" stroke-dashoffset="302" /></svg>
            <p class="absolute text-xl font-semibold">{{ modulesDone }}/{{ modules.length }}</p>
          </div>
          <div>
            <p class="lbl">Modules complete</p>
            <p class="mt-1 text-sm text-ink/65">{{ lessons.filter(handed).length }} of {{ lessons.length }} lessons</p>
            <p v-if="tasks.length" class="text-sm text-ink/65">{{ tasks.filter(handed).length }} of {{ tasks.length }} assignments</p>
          </div>
        </section>
        <section data-r class="card grid grid-cols-2 gap-4 p-6">
          <div><p class="lbl">Class tests</p><p class="mt-1 text-3xl font-semibold tracking-tight">{{ testAvg != null ? `${testAvg}%` : '–' }}</p><p class="text-xs text-ink/50">average score</p></div>
          <div><p class="lbl">Written answers</p><p class="mt-1 text-3xl font-semibold tracking-tight">{{ writtenAvg != null ? writtenAvg : '–' }}<span v-if="writtenAvg != null" class="text-base text-ink/40">/5</span></p><p class="text-xs text-ink/50">average mark</p></div>
        </section>
      </div>

      <!-- What to do now -->
      <div class="mt-4 grid gap-4 lg:grid-cols-3">
        <section data-r class="card p-6 lg:col-span-1">
          <p class="lbl">Up next</p>
          <template v-if="next">
            <p class="mt-1 font-semibold leading-snug">{{ next.title }}</p>
            <p class="text-sm text-ink/55">Module {{ next.weekNumber }} · {{ next.kind === 'lesson' ? 'lesson and class test' : 'assignment' }}</p>
            <button class="btn btn-sm btn-ink mt-3" @click="openNext">Go</button>
          </template>
          <p v-else class="mt-1 text-sm text-ink/60">You've done everything that's open. 🎉</p>
        </section>
        <section data-r class="card p-6">
          <p class="lbl">Builder Log this week</p>
          <div class="mt-2 flex items-center gap-2">
            <span v-for="n in 3" :key="n" class="grid size-9 place-items-center rounded-full text-sm font-semibold" :class="n <= logThisWeek ? 'bg-brand' : 'bg-paper text-ink/35'">{{ n <= logThisWeek ? '✓' : n }}</span>
            <span class="ml-1 text-sm text-ink/60">{{ logThisWeek }} of 3 points</span>
          </div>
          <p class="mt-2 text-xs text-ink/50">1 point an entry, up to 3 a week.</p>
          <NuxtLink v-if="logThisWeek < 3" to="/journey" class="btn btn-sm btn-line mt-3">Add an entry</NuxtLink>
        </section>
        <section data-r class="card p-6">
          <p class="lbl">Waiting for a mark</p>
          <p class="mt-1 text-3xl font-semibold tracking-tight">{{ waitingWritten.length + waitingTasks.length }}</p>
          <p class="text-sm text-ink/60"><template v-if="waitingWritten.length">{{ waitingWritten.length }} written answer{{ waitingWritten.length === 1 ? '' : 's' }}</template><template v-if="waitingWritten.length && waitingTasks.length"> · </template><template v-if="waitingTasks.length">{{ waitingTasks.length }} assignment{{ waitingTasks.length === 1 ? '' : 's' }}</template><template v-if="!waitingWritten.length && !waitingTasks.length">Nothing waiting. All marked.</template></p>
          <p class="mt-2 text-xs text-ink/50">The team marks these. Your points go up when they do.</p>
        </section>
      </div>

      <!-- Badges, streak and certificate -->
      <HubBadges />

      <!-- Module by module -->
      <section data-r class="card mt-4 overflow-hidden p-0">
        <p class="lbl px-6 pt-5">Module by module</p>
        <div class="overflow-x-auto">
          <table class="mt-3 w-full min-w-[640px] text-sm">
            <thead><tr class="text-left text-xs text-ink/45"><th class="px-6 py-2 font-medium">Module</th><th class="px-3 py-2 font-medium">Lessons</th><th class="px-3 py-2 font-medium">Class tests</th><th class="px-3 py-2 font-medium">Written</th><th class="px-3 py-2 font-medium">Assignment</th><th class="px-6 py-2 font-medium"></th></tr></thead>
            <tbody>
              <tr v-for="m in modules" :key="m.id" class="cursor-pointer border-t border-ink/[.06] hover:bg-paper/60" :class="m.locked && 'text-ink/45'" @click="navigateTo({ path: '/curriculum', query: { week: m.number } })">
                <td class="px-6 py-3"><span class="mr-2 font-mono text-xs text-ink/40">{{ pad2(m.number) }}</span><span class="font-medium">{{ m.title }}</span></td>
                <td class="px-3 py-3">
                  <div class="flex items-center gap-2"><div class="h-1.5 w-16 overflow-hidden rounded-full bg-paper"><div class="h-full rounded-full bg-brand" :style="{ width: `${m.lessons.length ? m.lessons.filter(handed).length / m.lessons.length * 100 : 0}%` }" /></div><span class="text-xs">{{ m.lessons.filter(handed).length }}/{{ m.lessons.length }}</span></div>
                </td>
                <td class="px-3 py-3">{{ modTest(m) != null ? `${modTest(m)}%` : '–' }}</td>
                <td class="px-3 py-3">{{ modWritten(m) }}</td>
                <td class="px-3 py-3">{{ modTask(m) }}</td>
                <td class="px-6 py-3 text-right"><span class="chip" :class="modState(m)[1]">{{ modState(m)[0] }}</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </HubState>
  </div>
</template>
