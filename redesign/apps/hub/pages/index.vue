<script setup lang="ts">
const { user } = useAuth()
const toast = useToast()
const root = ref<HTMLElement>()
const cohort = useCohort()
const { gate } = useChecklist()
const setup = computed(() => gate.value?.setup)
const { data: c, upcoming, currentWeek, totalWeeks, done, inCohort, live, checkIn, nextTask } = cohort
useReveal(root, () => cohort.status.value)

const learning = useLearning()
// Club members see their leaderboard points here (the same data as the Leaderboard page).
const board = useHubData('club-board', () => api('leaderboard').then(r => r.data), null as any)
const weekly = useHubData('weekly', () => api('weekly').then(r => r.data), null as any)
const news = useHubData('announcements', () => api('announcements').then(r => r.data), [] as any[])
const cobuild = useHubData('cofounders', () => api('cofounders').then(r => r.data), [] as any[])
// The Cohort pathway teaser (audit §3A): the join options this member's chapter offers right now.
// The API only lists a Cohort while applications are open, so the card's own state is the status flag.
const options = useHubData('cohort-options', () => api('memberships', { query: { options: 1 } }).then(r => r.data), null as any)
const cohortState = computed(() => (isClub || user.value?.role === 'community_member') ? options.data.value?.cohort?.state ?? null : null)
const TEASER_LABEL: Record<string, string> = { open: 'Applications open', applied: 'Application in review', waitlisted: 'On the waiting list' }
const streak = useHubData('streak', () => api('learn', { query: { streak: 1 } }).then(r => r.data), null as any)

// Club members follow 9 modules, so "this week" is the module they are on (same data as the Club class page).
const isClub = user.value?.role === 'club_member'
const cls = isClub ? useHubData('club-class', () => api('assignments', { query: { class: 1 } }).then(r => r.data), null as any) : null
const clubModule = computed(() => {
  const d = cls?.data.value; if (!d?.modules?.length) return null
  const n = d.stats?.next?.weekNumber
  return d.modules.find((m: any) => m.number === n) ?? d.modules[d.modules.length - 1]
})
const week = computed(() => isClub ? null : c.value.weeks.find(w => w.week_number === currentWeek.value))
// The big counter: the Club member's module, or the Cohort week.
const heroNo = computed(() => clubModule.value ? clubModule.value.number : currentWeek.value)
const heroTotal = computed(() => clubModule.value ? cls!.data.value.modules.length : totalWeeks.value)
const heroLabel = computed(() => isClub ? 'Module' : 'Week')
const nowLine = computed(() => clubModule.value ? `Module ${clubModule.value.number} of ${cls!.data.value.modules.length}: ${clubModule.value.title}` : week.value ? `This week: ${week.value.title}` : '')
const approved = computed(() => c.value.assignments.filter(done).length)
// The "up next" card can be showing an assignment from an earlier week (backlog); say so, never leave it as current work.
const taskOverdue = computed(() => !!nextTask.value && (nextTask.value.week_number < currentWeek.value || (nextTask.value.due_at && +new Date(nextTask.value.due_at) < Date.now())))
// Up next is the session happening now (check-in open) or the next one on the calendar.
const masterclass = computed(() => live.value ?? upcoming.value[0])
const code = ref(''); const checking = ref(false)
async function doCheckIn() {
  if (!live.value) return
  checking.value = true
  try { await checkIn(live.value, code.value); code.value = ''; toast('Checked in. See you inside.') } catch (e: any) { toast(e.message) } finally { checking.value = false }
}
const hour = new Date().getHours()
const hello = computed(() => `${hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'}${user.value?.firstName ? `, ${user.value.firstName}` : ''}`)
const ticker = computed(() => [
  ...(nowLine.value ? [nowLine.value] : []),
  ...(masterclass.value ? [`Next: ${masterclass.value.title}, ${fmtWhen(masterclass.value.starts_at)}`] : []),
  ...news.data.value.slice(0, 4).map((a: any) => a.title),
])

async function rsvp(s: { id: string; my_rsvp_status: string | null }) {
  const going = s.my_rsvp_status !== 'going'
  try { await api('rsvps', { method: 'POST', body: { sessionId: s.id, status: going ? 'going' : 'cancelled' } }); s.my_rsvp_status = going ? 'going' : 'cancelled'; toast(going ? 'You’re going' : 'RSVP removed') } catch (e: any) { toast(e.message) }
}
const answer = ref('')
async function postWeekly() {
  if (!answer.value.trim()) return
  try { await api('weekly', { method: 'POST', body: { action: 'answer', body: answer.value.trim() } }); answer.value = ''; await weekly.refresh(); toast('Posted to this week') } catch (e: any) { toast(e.message) }
}
async function cheer(r: any) {
  try { await api('weekly', { method: 'POST', body: { action: 'cheer', userId: r.userId } }); await weekly.refresh() } catch (e: any) { toast(e.message) }
}

const counter = ref<HTMLElement>()
// A scanned session QR opens /?checkin=<sessionId>&k=<code>: check in straight away, then tidy the address bar.
const route = useRoute()
onMounted(async () => {
  const sid = route.query.checkin as string | undefined
  if (sid) {
    navigateTo({ path: '/', query: {} }, { replace: true })
    try { await checkIn({ id: sid } as any, route.query.k as string | undefined); toast('Checked in. See you inside.') } catch (e: any) { toast(e.message) }
  }
  const { gsap } = await import('gsap')
  watch(() => cohort.status.value, s => { if (s === 'ready' && counter.value) gsap.from(counter.value, { duration: 1.4, scrambleText: { text: pad2(heroNo.value), chars: '0123456789', speed: .6 } }) }, { immediate: true })
})
</script>

<template>
  <div ref="root">
    <HubHead :eyebrow="`${hello},`" :title="inCohort ? 'Build your case. Get pitch-ready.' : 'Ideas start somewhere. Let’s build yours.'" :lede="inCohort ? `You’re in Week ${pad2(currentWeek)}. Here’s what needs your attention to stay on track.` : 'Explore, learn, and make progress at your own pace.'">
      <CtaLink :to="inCohort ? '/curriculum' : isClub ? '/class' : '/learn'" variant="brand">{{ inCohort ? 'View program' : 'Continue learning' }}</CtaLink>
      <template v-if="inCohort" #aside>
        <div class="text-right">
          <p class="label-mono text-white/50">{{ heroLabel }}</p>
          <p class="flex items-start justify-end font-medium leading-[.8] tracking-[-0.06em]"><span ref="counter" class="text-[clamp(6rem,11vw,11rem)] text-brand">{{ pad2(heroNo) }}</span><span class="mt-2 text-[clamp(2rem,3vw,3rem)] text-white/35">/{{ heroTotal }}</span></p>
          <div class="mt-4 flex h-10 items-end justify-end gap-1">
            <span v-for="w in heroTotal" :key="w" class="w-2.5 rounded-sm transition-all duration-700" :class="w < heroNo ? 'h-6 bg-brand' : w === heroNo ? 'h-10 bg-white' : 'h-3 bg-white/15'" />
          </div>
        </div>
      </template>
    </HubHead>

    <!-- Club members who haven't finished setting up: a short card, never a lock (docs/COMMUNITY_CLUB_MERGE.md). -->
    <NuxtLink v-if="setup" to="/checklist" class="mb-5 flex flex-wrap items-center gap-4 rounded-[22px] bg-sand p-5 transition hover:brightness-[.98]">
      <span class="grid size-11 place-items-center rounded-2xl bg-white/70 font-mono text-sm">{{ setup.done }}/{{ setup.total }}</span>
      <span class="min-w-0 flex-1"><span class="block font-semibold">Finish your setup (about two minutes)</span>
        <span class="block truncate text-sm text-ink/60">Still to do: {{ setup.parts.filter((p: any) => !p.done).map((p: any) => p.title).join(', ') }}</span></span>
      <span class="btn btn-sm btn-ink">Finish setup</span>
    </NuxtLink>

    <div v-if="ticker.length" class="mb-5 overflow-hidden rounded-full bg-white py-3 shadow-[0_0_0_1px_rgb(10_31_20/.07)]" aria-label="Latest">
      <div class="marquee"><span v-for="(t, i) in [...ticker, ...ticker]" :key="i" class="flex items-center gap-6 pr-6 text-sm font-medium"><span class="size-1.5 rounded-full bg-brand" />{{ t }}</span></div>
    </div>

    <HubState :status="cohort.status.value" :error="cohort.error.value" :rows="4" @retry="cohort.refresh()">
      <div class="grid gap-4 lg:grid-cols-12">
        <!-- Next step: the Cohort's assignment, or the Club's continue-learning module card (no homework framing for self-paced members) -->
        <section data-r class="relative overflow-hidden rounded-[22px] bg-brand p-6 md:p-8 lg:col-span-8">
          <div class="bg-grid pointer-events-none absolute inset-0" />
          <div class="relative">
            <p class="label-mono text-ink/60">{{ isClub ? 'Continue learning' : 'Your next step' }}</p>
            <template v-if="inCohort && nextTask">
              <h2 class="mt-3 max-w-[30rem] text-2xl font-medium leading-tight tracking-tight md:text-[30px]">{{ nextTask.title }}</h2>
              <p class="mt-2 line-clamp-3 max-w-[34rem] text-[15px] text-ink/70">{{ nextTask.brief }}</p>
              <div class="mt-6 flex flex-wrap items-center gap-3">
                <CtaLink :to="`/curriculum?week=${nextTask.week_number}&tab=assignment`" variant="ink">Start assignment</CtaLink>
                                <span class="chip bg-white" :class="taskOverdue ? 'text-[#8a4a00]' : 'text-ink'"><HubIcon name="clock" :size="13" /> Week {{ nextTask.week_number }}{{ taskOverdue ? ' · Overdue' : nextTask.due_at ? ` · Due ${fmtDate(nextTask.due_at)}` : '' }}</span>
              </div>
            </template>
            <template v-else-if="isClub && clubModule">
              <h2 class="mt-3 max-w-[30rem] text-2xl font-medium leading-tight tracking-tight md:text-[30px]">Module {{ clubModule.number }} of {{ cls?.data.value?.modules?.length ?? 9 }}: {{ clubModule.title }}</h2>
              <div class="mt-4 h-2 max-w-[30rem] overflow-hidden rounded-full bg-ink/20"><div class="h-full rounded-full bg-white transition-all" :style="{ width: `${clubModule.total ? Math.round(clubModule.done / clubModule.total * 100) : 0}%` }" /></div>
              <p class="mt-2 text-sm text-ink/70">{{ clubModule.done }} of {{ clubModule.total }} done · pick up right where you left off.</p>
              <CtaLink to="/class" variant="ink" class="mt-6">Resume module</CtaLink>
            </template>
            <template v-else-if="inCohort">
              <h2 class="mt-3 text-2xl font-medium md:text-[30px]">All caught up.</h2>
              <p class="mt-2 text-[15px] text-ink/70">Every assignment so far is handed in. Use the time to talk to users.</p>
            </template>
            <template v-else>
              <h2 class="mt-3 text-2xl font-medium md:text-[30px]">Start with the Club path.</h2>
              <p class="mt-2 text-[15px] text-ink/70">You’re not in a Cohort yet. The library and the Club lessons are open to you.</p>
              <CtaLink to="/learn" variant="ink" class="mt-6">Open the library</CtaLink>
            </template>
            <template v-if="inCohort">
              <p class="mt-8 text-xs text-ink/60">{{ approved }} of {{ c.assignments.length }} assignments handed in</p>
            </template>
          </div>
        </section>

        <!-- Membership -->
        <section data-r class="relative overflow-hidden rounded-[22px] bg-deep p-6 text-white lg:col-span-4">
          <div class="bg-grid-dark absolute inset-0 opacity-40" />
          <div class="relative flex h-full flex-col">
            <div class="flex items-center justify-between"><span class="label-mono text-white/50">You</span><span class="chip bg-white/10 text-white">{{ roleLabel(user?.role ?? '') }}</span></div>
            <p class="mt-6 font-hand text-2xl text-brand-300">{{ c.membership?.chapter_name ?? 'Venture Built Hub' }}</p>
            <h3 class="text-3xl font-medium tracking-tight">{{ c.membership?.cohort_name ?? 'Club member' }}</h3>
            <p class="mt-2 text-sm text-white/65">{{ nowLine || 'Learn at your own pace and meet people to build with.' }}</p>
            <NuxtLink v-if="user?.role === 'club_member'" to="/leaderboard" class="mt-5 flex items-center gap-3 rounded-2xl bg-white/[.07] p-3 hover:bg-white/[.12]">
              <span class="chip bg-white/15 text-white">{{ board.data.value?.mine?.rank && board.data.value.mine.score ? `#${board.data.value.mine.rank}` : 'Club board' }}</span>
              <span class="text-sm text-white/70"><span class="font-semibold text-white">{{ board.data.value?.mine?.score ?? 0 }}</span> points on the Club leaderboard</span>
            </NuxtLink>
            <div v-else class="mt-5 flex items-center gap-3 rounded-2xl bg-white/[.07] p-3">
              <span v-if="learning.level.value" class="chip text-ink" :class="LEVEL_TONE[learning.level.value]">{{ LEVEL_LABEL[learning.level.value] }}</span>
              <NuxtLink v-else to="/progress" class="chip bg-white/15 text-white hover:bg-white/25">View my progress</NuxtLink>
              <span class="text-sm text-white/70"><span class="font-semibold text-white">{{ learning.points.value }}</span> learning points</span>
            </div>
            <p v-if="streak.data.value?.streak" class="mt-3 flex items-center gap-2 text-sm" :class="streak.data.value.atRisk ? 'text-amber-300' : 'text-white/70'">
              <HubIcon name="fire" :size="14" />
              <span><span class="font-semibold text-white">{{ streak.data.value.streak }}</span> day streak</span>
              <span v-if="streak.data.value.atRisk" class="font-medium">· ends today, open the Hub to keep it</span>
              <span v-else-if="streak.data.value.forgivenLeft" class="text-white/40">· 1 skip in hand</span>
            </p>
            <NuxtLink to="/progress" class="mt-auto pt-6 text-sm text-brand-300 hover:text-white">See your progress →</NuxtLink>
          </div>
        </section>

        <!-- Up next, with check-in during the attendance window -->
        <section v-if="masterclass" data-r class="relative flex flex-wrap gap-5 overflow-hidden rounded-[22px] p-6 lg:col-span-5" :class="live ? 'bg-ink text-white' : 'bg-sand'">
          <div class="grid h-24 w-20 shrink-0 rotate-[-4deg] place-items-center rounded-2xl bg-white text-center text-ink shadow-lg">
            <div><p class="label-mono">{{ fmtMonth(masterclass.starts_at) }}</p><p class="text-3xl font-semibold leading-none">{{ fmtDay(masterclass.starts_at) }}</p></div>
          </div>
          <div class="min-w-0 flex-1">
            <p class="label-mono" :class="live ? 'text-brand-300' : 'text-ink/60'">{{ live ? 'Happening now' : 'Up next' }} · {{ masterclass.format }}</p>
            <h3 class="mt-1 font-semibold leading-snug">{{ masterclass.title }}</h3>
            <p class="mt-1 text-sm" :class="live ? 'text-white/60' : 'text-ink/60'">{{ fmtTime(masterclass.starts_at) }} · {{ masterclass.location || (masterclass.meeting_link ? 'Online' : 'TBC') }}</p>
            <template v-if="live">
              <p v-if="live.my_checked_in" class="mt-3 inline-flex items-center gap-2 rounded-full bg-brand px-4 py-2 text-sm text-ink"><HubIcon name="check" :size="15" /> You’re checked in</p>
              <form v-else class="mt-3 flex max-w-xs gap-2" @submit.prevent="doCheckIn">
                <input v-if="live.scope !== 'network'" v-model="code" maxlength="12" aria-label="Check-in code" class="h-10 min-w-0 flex-1 rounded-full bg-white/10 px-4 font-mono uppercase tracking-[.25em] text-white outline-none placeholder:tracking-normal placeholder:text-white/40" placeholder="Code on screen">
                <button class="btn btn-sm btn-brand" :disabled="checking">Check in</button>
              </form>
              <p v-if="!live.my_checked_in && live.scope !== 'network'" class="mt-2 text-xs text-white/45">Or scan the QR at the door.</p>
            </template>
            <div v-else class="mt-3 flex flex-wrap gap-2">
              <button class="btn btn-sm" :class="masterclass.my_rsvp_status === 'going' ? 'btn-ink' : 'btn-line'" @click="rsvp(masterclass)">{{ masterclass.my_rsvp_status === 'going' ? 'Going ✓' : 'RSVP' }}</button>
              <HubCalendar :event="masterclass" small />
            </div>
          </div>
        </section>

        <!-- Upcoming -->
        <section v-if="upcoming.length" data-r class="card p-6" :class="masterclass ? 'lg:col-span-7' : 'lg:col-span-12'">
          <div class="flex items-center justify-between"><h3 class="text-lg font-medium">Upcoming sessions</h3><NuxtLink to="/events" class="text-sm text-ink/55 hover:text-ink">All events →</NuxtLink></div>
          <ul class="mt-3 divide-y divide-ink/[.07]">
            <li v-for="s in upcoming.filter(x => x.id !== masterclass?.id).slice(0, 4)" :key="s.id" class="flex items-center gap-4 py-3">
              <span class="w-12 shrink-0 text-center"><span class="label-mono block text-ink/40">{{ fmtMonth(s.starts_at) }}</span><span class="text-lg font-semibold">{{ fmtDay(s.starts_at) }}</span></span>
              <span class="min-w-0 flex-1"><span class="block truncate text-[14px] font-medium">{{ s.title }}</span><span class="text-xs text-ink/50">{{ fmtTime(s.starts_at) }} · {{ s.location || 'Online' }}</span></span>
              <button class="btn btn-sm shrink-0" :class="s.my_rsvp_status === 'going' ? 'btn-brand' : 'btn-line'" @click="rsvp(s)">{{ s.my_rsvp_status === 'going' ? 'Going ✓' : 'RSVP' }}</button>
            </li>
          </ul>
        </section>

        <!-- This week -->
        <section v-if="weekly.data.value" data-r class="card p-6 lg:col-span-7">
          <p class="label-mono text-ink/45">{{ isClub ? 'Optional — one thing you’ve learned recently' : 'This week' }} · {{ weekly.data.value.count }} shared</p>
          <h3 class="mt-1 font-hand text-[2.4rem] leading-none text-deep">{{ weekly.data.value.prompt }}</h3>
          <p v-if="weekly.data.value.mine" class="mt-4 rounded-2xl bg-mint/60 p-3 text-sm"><span class="font-medium">You:</span> {{ weekly.data.value.mine }}<span v-if="weekly.data.value.myCheers" class="ml-2 text-ink/50">· {{ weekly.data.value.myCheers }} cheers</span></p>
          <form class="mt-4 flex gap-2" @submit.prevent="postWeekly">
            <input v-model="answer" class="field" :placeholder="isClub ? 'Share a takeaway (optional)' : weekly.data.value.mine ? 'Change your answer' : 'One line is enough'" maxlength="200">
            <button class="btn btn-ink shrink-0" :disabled="!answer.trim()" :class="!answer.trim() && 'opacity-40'">Post</button>
          </form>
          <ul class="mt-4 space-y-2">
            <li v-for="r in weekly.data.value.recent" :key="r.userId" class="flex items-start gap-3 rounded-2xl bg-paper p-3">
              <HubAvatar :initials="initialsOf(r.name)" :hue="hueOf(r.userId)" size="sm" />
              <p class="flex-1 text-sm"><span class="font-medium">{{ r.name }}</span> · {{ r.body }}</p>
              <button v-if="r.userId !== user?.id" class="chip shrink-0 transition hover:bg-mint" :class="r.cheered ? 'bg-brand' : 'bg-white'" :disabled="r.cheered" @click="cheer(r)"><HubIcon name="fire" :size="13" /> {{ r.cheers }}</button>
              <span v-else class="chip shrink-0 bg-white"><HubIcon name="fire" :size="13" /> {{ r.cheers }}</span>
            </li>
          </ul>
        </section>

        <!-- Co-builders -->
        <section data-r class="card p-6 lg:col-span-5">
          <div class="flex items-center justify-between"><h3 class="text-lg font-medium">Co-builder requests</h3><NuxtLink to="/cofounders" class="text-sm text-ink/55 hover:text-ink">All →</NuxtLink></div>
          <p v-if="!cobuild.data.value.length" class="mt-4 text-sm text-ink/55">No open requests yet. <NuxtLink to="/cofounders" class="underline">Post one</NuxtLink>.</p>
          <ul class="mt-3 space-y-3">
            <li v-for="p in cobuild.data.value.slice(0, 3)" :key="p.id" class="flex items-center gap-3">
              <HubAvatar :initials="initialsOf(fullName(p))" :hue="hueOf(p.user_id)" />
              <span class="min-w-0 flex-1"><span class="block truncate text-sm font-medium">{{ p.headline }}</span><span class="text-xs text-ink/50">{{ fullName(p) }}<span v-if="trackTag(p.poster_role)" class="ml-1.5 inline-block rounded-full px-2 py-px align-middle text-[10px] font-semibold uppercase tracking-wide" :class="trackTag(p.poster_role)!.cls">{{ trackTag(p.poster_role)!.label }}</span> · needs {{ p.looking_for.join(', ') }}</span></span>
            </li>
          </ul>
        </section>

        <!-- The WhatsApp Community, for everyone -->
        <a data-r href="https://chat.whatsapp.com/BmixBvnCCSBAoOxffSxVVS?mode=gi_t" target="_blank" rel="noopener" class="card flex flex-wrap items-center gap-4 p-5 transition hover:-translate-y-0.5 lg:col-span-12">
          <span class="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#25D366] text-2xl text-white">💬</span>
          <span class="min-w-0 flex-1"><span class="block text-lg font-medium">Join the Venture Built WhatsApp Community</span><span class="block text-sm text-ink/55">Announcements, events and other builders, all in one place.</span></span>
          <span class="btn btn-ink">Join on WhatsApp ↗</span>
        </a>

        <!-- Cohort pathway teaser (low pressure, driven by the chapter's cohort status flag) -->
        <section v-if="cohortState && cohortState !== 'declined'" data-r class="relative overflow-hidden rounded-[22px] bg-ink p-6 text-white lg:col-span-12">
          <div class="bg-grid-dark pointer-events-none absolute inset-0 opacity-60" />
          <div class="relative flex flex-wrap items-center justify-between gap-5">
            <div class="max-w-2xl">
              <p class="label-mono text-brand-300">Cohort 1 · <span class="text-white/70">{{ TEASER_LABEL[cohortState] ?? 'Applications open' }}</span></p>
              <h3 class="mt-2 text-xl font-medium tracking-tight md:text-2xl">Ready to take your idea further?</h3>
              <p class="mt-1 text-sm text-white/65">Our next 12-week Cohort is where self-paced builders get mentorship, deadlines, and pitch prep.</p>
            </div>
            <template v-if="cohortState === 'open'">
              <a class="btn btn-brand shrink-0" :href="`${useRuntimeConfig().public.siteUrl}/apply`" target="_blank" rel="noopener">Apply to the Cohort</a>
            </template>
            <p v-else class="text-sm text-white/55">The team reviews Cohort applications every week — nothing for you to do.</p>
          </div>
        </section>
      </div>
    </HubState>
  </div>
</template>
