<script setup lang="ts">
const { user } = useAuth()
const lb = useHubData('leaderboard', () => api('leaderboard').then(r => r.data), null as any)
const root = ref<HTMLElement>(); useReveal(root, () => lb.status.value)
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Leaderboard" :title="lb.data.value?.ranking ? 'Who’s showing up' : 'Everyone building this term'" :lede="lb.data.value?.ranking ? 'Points for hand-ins, check-ins and helping others.' : 'Ranking is off for now, so here’s everyone taking part. Points come back when the team turns ranking on.'" />
    <HubState skeleton="list" :status="lb.status.value" :error="lb.error.value" :empty="!lb.data.value?.top?.length" empty-text="No one on the board yet." @retry="lb.refresh()">
      <p v-if="lb.data.value.mine && lb.data.value.ranking" data-r class="card mb-4 p-5 text-sm">You’re <span class="font-semibold">#{{ lb.data.value.mine.rank }}</span> with {{ lb.data.value.mine.points }} points.</p>
      <ol class="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        <li v-for="(p, i) in lb.data.value.top" :key="p.userId" data-r class="card flex items-center gap-3 p-4" :class="p.userId === user?.id && 'ring-2 ring-brand'">
          <span v-if="lb.data.value.ranking" class="w-8 text-center text-lg font-semibold" :class="i < 3 ? 'text-deep' : 'text-ink/35'">{{ i + 1 }}</span>
          <HubAvatar :initials="initialsOf(fullName(p))" :hue="hueOf(p.userId)" size="sm" />
          <span class="flex-1 truncate text-sm font-medium">{{ fullName(p) }}<span v-if="p.userId === user?.id" class="text-ink/45"> (you)</span></span>
          <span v-if="p.points != null" class="chip">{{ p.points }} pts</span>
        </li>
      </ol>
    </HubState>
  </div>
</template>
