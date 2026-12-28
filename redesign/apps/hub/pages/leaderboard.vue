<script setup lang="ts">
const { user } = useAuth()
const toast = useToast()
// Everyone sees the Club board. Cohort members (and mentors and admins) see their Cohort board first and can switch.
const board = ref<'' | 'club' | 'cohort'>('')
const period = ref<'all' | 'week'>('week')   // Club board: this week (resets every Monday) or all time
const lb = useHubData('leaderboard', () => api('leaderboard', { query: { ...(board.value ? { board: board.value } : {}), period: period.value } }).then(r => r.data), null as any)
watch([board, period], () => lb.refresh())
const root = ref<HTMLElement>(); useReveal(root, () => lb.status.value)

const d = computed<any>(() => lb.data.value)
const isClub = computed(() => d.value?.board === 'club' || d.value?.scoring === 'club')
const onBoard = computed(() => !isClub.value || user.value?.role === 'club_member')
const pts = (p: any) => p?.score ?? p?.points
const since = computed(() => d.value?.since ? new Date(d.value.since).toLocaleDateString(undefined, { day: 'numeric', month: 'long' }) : '')

// Where your own points came from.
const parts = computed<[string, number][]>(() => {
  const b = d.value?.mine?.breakdown; if (!b) return []
  const all: [string, number][] = d.value.scoring === 'club'
    ? [['Lesson tests', b.tests], ['Written answers', b.written], ['Assignments', b.assignments], ['Builder Log', b.log], ['Bonus', b.bonus]]
    : [['Sessions', b.sessions], ['Assignments', b.assignments], ['Strategy sessions', b.strategy], ['Pitch', b.pitched], ['Builder Log', b.log], ['Other', b.extras]]
  return all.filter(([, n]) => n)
})

</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Leaderboard" :title="d?.ranking ? 'Who’s showing up' : 'Everyone building this term'"
      :lede="d?.ranking ? (isClub ? 'Points for your lesson tests, written answers, assignments and Builder Log, plus bonuses from the team.' : 'Points for hand-ins, check-ins and helping others.') : 'Ranking is off for now, so here’s everyone taking part. Points come back when the team turns ranking on.'" />

    <div v-if="d?.seesCohort" class="mb-4 tabs" role="tablist">
      <button role="tab" class="tab" :aria-selected="!isClub" @click="board = 'cohort'">Cohort board</button>
      <button role="tab" class="tab" :aria-selected="isClub" @click="board = 'club'">Club board</button>
    </div>
    <div v-if="isClub && d?.ranking" class="mb-4 tabs" role="tablist">
      <button role="tab" class="tab" :aria-selected="period === 'week'" @click="period = 'week'">This week</button>
      <button role="tab" class="tab" :aria-selected="period === 'all'" @click="period = 'all'">All time</button>
    </div>
    <p v-if="isClub && d?.ranking && period === 'week'" class="mb-4 text-sm text-ink/60">Points earned since Monday. It starts again every Monday, so anyone can top it.</p>
    <p v-if="isClub && !onBoard && d" data-r class="card mb-4 p-5 text-sm text-ink/65">This is the Club class leaderboard.{{ user?.role === 'cohort_member' ? ' Your own points are on the Cohort board.' : ' Join the Club class to get on it.' }}</p>

    <HubState skeleton="list" :status="lb.status.value" :error="lb.error.value" :empty="!d?.top?.length" empty-text="No one on the board yet." @retry="lb.refresh()">
      <div v-if="d.mine && d.ranking" data-r class="card mb-4 p-5 text-sm">
        <p v-if="d.mine.rank && (pts(d.mine) ?? 0) > 0">You’re <span class="font-semibold">#{{ d.mine.rank }}</span> of {{ d.mine.of }} with <span class="font-semibold">{{ pts(d.mine) }}</span> points<span v-if="since"> since {{ since }}</span>.</p>
        <p v-else-if="(pts(d.mine) ?? 0) === 0">Complete your first {{ isClub ? 'module' : 'assignment' }} to join the leaderboard<span v-if="since && d.mine.rank"> — you’ll be #{{ d.mine.rank }} of {{ d.mine.of }} once you do.</span></p>
        <p v-else>You have <span class="font-semibold">{{ pts(d.mine) }}</span> points<span v-if="since"> since {{ since }}</span>.</p>
        <div v-if="parts.length" class="mt-3 flex flex-wrap gap-1.5">
          <span v-for="[l, n] in parts" :key="l" class="chip">{{ l }}: {{ n }}</span>
        </div>
      </div>
      <ol class="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        <li v-for="p in d.top" :key="p.userId" data-r class="card flex items-center gap-3 p-4" :class="p.userId === user?.id && 'ring-2 ring-brand'">
          <span v-if="d.ranking" class="w-8 text-center text-lg font-semibold" :class="(p.rank ?? 99) <= 3 ? 'text-deep' : 'text-ink/35'">{{ p.rank }}</span>
          <HubAvatar :initials="initialsOf(fullName(p))" :hue="hueOf(p.userId)" size="sm" />
          <span class="flex-1 truncate text-sm font-medium">{{ fullName(p) }}<span v-if="p.userId === user?.id" class="text-ink/45"> (you)</span></span>
          <span v-if="pts(p) != null" class="chip">{{ pts(p) }} pts</span>
        </li>
      </ol>
    </HubState>
  </div>
</template>
