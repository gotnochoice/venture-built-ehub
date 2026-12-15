<script setup lang="ts">
// Admin home: quick links, the numbers that need attention, members by pathway, and the leaderboard ranking switch.
const toast = useToast(); const { user } = useAuth()
const { isSuper } = useAdminScope()
const QUICK = [
  ['/admin/announcements', 'Send an announcement', 'Post to the Hub and email members. Can ask a question, like T-shirt size.'],
  ['/admin/onboarding', 'See who has done the checklist', 'Track onboarding, remind people, copy emails.'],
  ['/admin/gradebook', 'See class progress', 'Who has finished which lesson, who is behind, and the work to read.'],
  ['/admin/review', 'Check student work', 'Approve or send back submitted assignments.'],
  ['/admin/applications', 'Review applications', 'Accept or decline people who applied.'],
  ['/admin/attendance', 'Take attendance', 'QR codes and who showed up.'],
  ['/admin/jobs', 'Approve job posts', 'Check roles posted by companies before students see them.'],
  ['/admin/engagement', 'Nudge quiet members', 'Find who has not been on the Hub and email them.'],
  ['/admin/tools', 'Add a build tool', 'Share a free or paid tool that helps members build.'],
]
// Counts across every chapter this admin can see (super admins: all of them).
const stats = useHubData('admin-overview', async () => {
  const list: any[] = (await api('chapters')).data ?? []
  const mine = isSuper.value ? list : list.filter(c => c.id === user.value?.chapterId)
  let cohorts = 0, applications = 0; const pathway = { cohort: 0, club: 0, community: 0 }
  await Promise.all(mine.map(async ch => {
    const [co, people] = await Promise.all([api('cohorts', { query: { chapterId: ch.id } }).then(r => r.data ?? []), api('members', { query: { chapterId: ch.id } }).then(r => r.data ?? []).catch(() => [])])
    cohorts += co.filter((c: any) => c.kind === 'program').length
    for (const p of people) { if (p.role === 'cohort_member') pathway.cohort++; else if (p.role === 'club_member') pathway.club++; else if (p.role === 'community_member') pathway.community++ }
    const apps = await Promise.all(co.map((c: any) => api('memberships', { query: { cohortId: c.id, status: 'applied' } }).then(r => (r.data ?? []).length).catch(() => 0)))
    applications += apps.reduce((a: number, b: number) => a + b, 0)
  }))
  const queue = await api('submissions', { query: { queue: 1 } }).then(r => (r.data ?? []).length).catch(() => 0)
  return { cohorts, applications, queue, chapters: mine.length, pathway }
}, null as any)

const ranking = ref<boolean | null>(null)
onMounted(async () => { try { ranking.value = !!(await api('leaderboard', { query: { settings: 1 } })).data?.on } catch { ranking.value = null } })
async function toggleRanking() {
  const on = !ranking.value
  try { await api('leaderboard', { method: 'POST', body: { action: 'set-ranking', on } }); ranking.value = on; toast(on ? 'Ranking is on' : 'Ranking is off') } catch (e: any) { toast(e.message) }
}
const s = computed(() => stats.data.value)
const root = ref<HTMLElement>(); useReveal(root, () => stats.status.value)
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Admin" :title="`Hello, ${user?.firstName ?? 'admin'}`" lede="Everything at a glance. Pick a job below or use the menu on the left.">
      <NuxtLink to="/" class="btn btn-sm btn-line border-white/20 text-white">Member view</NuxtLink>
    </HubHead>

    <HubState skeleton="cards" :status="stats.status.value" :error="stats.error.value" :rows="4" @retry="stats.refresh()">
      <div class="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <NuxtLink v-for="[n, l, to] in [[s.applications, 'Pending applications', '/admin/applications'], [s.queue, 'Work to check', '/admin/review'], [s.cohorts, 'Cohorts', '/admin/cohorts'], [s.chapters, 'Chapters', '/admin/chapters']]" :key="l as string" :to="to as string" data-r class="card p-5">
          <p class="text-3xl font-semibold tabular-nums">{{ n }}</p><p class="mt-1 text-xs text-ink/55">{{ l }}</p>
        </NuxtLink>
      </div>
      <section data-r class="card mb-4 p-6">
        <h2 class="font-semibold">Members by pathway</h2><p class="text-sm text-ink/55">Cohort and Club are separate programmes. Community is everyone else on the Hub.</p>
        <div class="mt-4 grid gap-3 sm:grid-cols-3">
          <div v-for="[n, l, c] in [[s.pathway.cohort, 'Cohort members', 'bg-mint'], [s.pathway.club, 'Club members', 'bg-sky/60'], [s.pathway.community, 'Community members', 'bg-sand']]" :key="l as string" class="rounded-2xl p-4" :class="c as string">
            <p class="text-2xl font-semibold tabular-nums">{{ n }}</p><p class="text-sm text-ink/60">{{ l }}</p></div>
        </div>
      </section>
    </HubState>

    <h2 class="mb-3 mt-6 text-lg font-semibold">What do you want to do?</h2>
    <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <NuxtLink v-for="[to, t, d] in QUICK" :key="to" :to="to" data-r class="card group flex items-start gap-3 p-5">
        <span class="flex-1"><span class="block font-medium">{{ t }}</span><span class="mt-1 block text-sm text-ink/55">{{ d }}</span></span>
        <HubIcon name="arrow" :size="16" class="mt-1 text-ink/30 transition group-hover:translate-x-1 group-hover:text-ink" />
      </NuxtLink>
    </div>

    <section class="card mt-6 flex flex-wrap items-center gap-4 p-6">
      <div class="min-w-0 flex-1"><h2 class="font-semibold">Leaderboard ranking</h2>
        <p class="text-sm text-ink/55">While ranking is off, the leaderboard lists everyone in the Cohort and the Club in name order, with no positions or points.</p></div>
      <p v-if="!isSuper" class="text-xs text-ink/45">Only a super admin can change this.</p>
      <button class="btn btn-sm" :class="ranking ? 'btn-ink' : 'btn-line'" :disabled="ranking === null || !isSuper" @click="toggleRanking">{{ ranking === null ? 'Loading…' : ranking ? 'Ranking is on · turn off' : 'Ranking is off · turn on' }}</button>
    </section>
  </div>
</template>
