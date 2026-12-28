<script setup lang="ts">
// Club badges, the weekly streak and the Club certificate (worked out by the server: backend/ehub/awards.js).
const aw = useHubData('club-awards', () => api('awards').then(r => r.data), null as any)
onMounted(() => { if (aw.status.value === 'ready') aw.refresh() })
const d = computed<any>(() => aw.data.value)
const groups = computed(() => !d.value ? [] : [
  { title: 'Module badges', items: d.value.badges.filter((b: any) => b.group === 'module') },
  { title: 'Milestones', items: d.value.badges.filter((b: any) => b.group === 'milestone') },
  { title: 'Habits', items: d.value.badges.filter((b: any) => b.group === 'skill') },
])
const open = ref<string | null>(null)
const { level } = useLearning()
</script>

<template>
  <div v-if="d" class="mt-4 grid gap-4 lg:grid-cols-3">
    <!-- Certificate -->
    <section data-r class="card relative overflow-hidden p-6" :class="d.certificate ? 'bg-sand' : ''">
      <p class="lbl">Club certificate</p>
      <template v-if="d.certificate">
        <p class="mt-3 text-2xl font-semibold tracking-tight">🎓 You graduated from the Club</p>
        <p class="mt-1 text-sm text-ink/65">Share it on LinkedIn or send the link to anyone.</p>
        <NuxtLink :to="`/certificate/${d.certificate.code}`" class="btn btn-ink mt-4">See and share your certificate</NuxtLink>
      </template>
      <template v-else>
        <p class="mt-3 text-4xl font-semibold tracking-tight">{{ d.modulesDone }}<span class="text-lg font-normal text-ink/45"> / 9 modules</span></p>
        <div class="mt-3 h-2 overflow-hidden rounded-full bg-ink/10"><div class="h-full rounded-full bg-brand" :style="{ width: `${Math.round(d.modulesDone / 9 * 100)}%` }" /></div>
        <p class="mt-2 text-sm text-ink/60">Finish all 9 modules to get your Club certificate, ready to add to LinkedIn.</p>
      </template>
    </section>
    <!-- Streak -->
    <section data-r class="card p-6">
      <p class="lbl">Weekly streak</p>
      <p class="mt-3 text-4xl font-semibold tracking-tight">🔥 {{ d.streak.current }}<span class="text-lg font-normal text-ink/45"> week{{ d.streak.current === 1 ? '' : 's' }}</span></p>
      <p class="mt-2 text-sm text-ink/60">{{ d.streak.thisWeek ? 'This week counts. See you next week!' : 'Hand in a lesson or write in your Builder Log this week to keep it going.' }}</p>
      <p class="mt-1 text-xs text-ink/45">Best: {{ d.streak.best }} week{{ d.streak.best === 1 ? '' : 's' }}</p>
    </section>
    <!-- Count -->
    <section data-r class="card p-6">
      <p class="lbl">Badges</p>
      <p class="mt-3 text-4xl font-semibold tracking-tight">{{ d.earnedCount }}<span class="text-lg font-normal text-ink/45"> / {{ d.badges.length }}</span></p>
      <p class="mt-2 text-sm text-ink/60">Earn them by finishing modules, keeping your streak and showing up. Tap one to see how.</p>
      <p v-if="level" class="mt-3 text-sm">Founder level: <span class="chip" :class="LEVEL_TONE[level]">{{ LEVEL_LABEL[level] }}</span></p>
      <NuxtLink v-else to="/class" class="mt-3 inline-block text-sm font-medium text-deep underline underline-offset-4">Find your founder level</NuxtLink>
    </section>
    <!-- All badges -->
    <section data-r class="card p-6 lg:col-span-3">
      <div v-for="g in groups" :key="g.title" class="mb-5 last:mb-0">
        <p class="mb-3 text-sm font-semibold">{{ g.title }}</p>
        <div class="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-9">
          <button v-for="b in g.items" :key="b.key" class="flex min-w-0 flex-col items-center gap-1.5 rounded-2xl p-2 text-center transition hover:bg-paper" :aria-expanded="open === b.key" @click="open = open === b.key ? null : b.key">
            <span class="grid size-14 place-items-center rounded-full text-xl font-semibold ring-4" :class="b.earned ? (b.group === 'module' ? 'bg-brand text-ink ring-mint' : 'bg-sand ring-sand/40') : 'bg-paper text-ink/30 ring-ink/5 grayscale'">{{ b.icon }}</span>
            <span class="text-xs font-medium leading-tight" :class="!b.earned && 'text-ink/45'">{{ b.name }}</span>
            <span v-if="!b.earned && b.progress" class="text-[10px] text-ink/40">{{ b.progress }}</span>
          </button>
        </div>
        <p v-for="b in g.items.filter((x: any) => x.key === open)" :key="b.key" class="mt-2 rounded-xl bg-paper p-3 text-sm"><b>{{ b.name }}</b> · {{ b.earned ? 'Earned ✓ ' : '' }}{{ b.how }}</p>
      </div>
    </section>
  </div>
</template>
