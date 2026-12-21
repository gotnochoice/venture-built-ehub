<script setup lang="ts">
const { user } = useAuth()
const toast = useToast()
const lb = useHubData('leaderboard', () => api('leaderboard').then(r => r.data), null as any)
const root = ref<HTMLElement>(); useReveal(root, () => lb.status.value)

const d = computed<any>(() => lb.data.value)
const isClub = computed(() => d.value?.scoring === 'club' || user.value?.role === 'club_member')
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

// A Club member chooses whether other members see them on the board.
const saving = ref(false)
async function setShown(on: boolean) {
  saving.value = true
  try { await api('leaderboard', { method: 'POST', body: { action: 'board-optin', on } }); toast(on ? 'You’re on the Club board.' : 'You’re hidden from the Club board.'); await lb.refresh() }
  catch (e: any) { toast(e.message) } finally { saving.value = false }
}
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Leaderboard" :title="d?.ranking ? 'Who’s showing up' : 'Everyone building this term'"
      :lede="d?.ranking ? (isClub ? 'Points for your lesson tests, written answers, assignments and Builder Log, plus bonuses from the team.' : 'Points for hand-ins, check-ins and helping others.') : 'Ranking is off for now, so here’s everyone taking part. Points come back when the team turns ranking on.'" />

    <p v-if="isClub && d?.optInReady && d.optedIn === false" data-r class="card mb-4 flex flex-wrap items-center gap-3 p-5 text-sm">
      <span class="flex-1">You’re hidden from the Club board, so other members don’t see you. Your points still count.</span>
      <button class="btn btn-sm btn-ink" :disabled="saving" @click="setShown(true)">Show me on the board</button>
    </p>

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
      <p v-if="isClub && d.optInReady && d.optedIn !== false" class="mt-4 text-xs text-ink/50">Rather not be shown to other members?
        <button class="underline underline-offset-2" :disabled="saving" @click="setShown(false)">Hide me from the board</button></p>
    </HubState>
  </div>
</template>
