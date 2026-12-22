<script setup lang="ts">
const route = useRoute(); const router = useRouter(); const toast = useToast()
const cohort = useCohort()
const { data: c, currentWeek: cohortWeek, totalWeeks, done, inCohort, nextTask } = cohort
// Club members see the same page as a guide to the Club's 9 modules: lessons with a class test, then an assignment, in order.
const { user } = useAuth()
const isClub = computed(() => user.value?.role === 'club_member')
const cls = useHubData('club-class', () => api('assignments', { query: { class: 1 } }).then(r => r.data), null as any)
onMounted(() => { if (isClub.value && cls.status.value === 'ready') cls.refresh() })   // pick up lessons done on the Club class page
const clubModules = computed<any[]>(() => cls.data.value?.modules ?? [])
const clubMod = (n: number) => clubModules.value.find(m => m.number === n)
const clubNext = computed(() => cls.data.value?.stats?.next ?? null)
// The Club's current module is where the next thing to do is; with nothing left, the last module.
const currentWeek = computed(() => isClub.value ? (clubNext.value?.weekNumber ?? clubModules.value.at(-1)?.number ?? cohortWeek.value) : cohortWeek.value)
const unit = computed(() => isClub.value ? 'Module' : 'Week')
const sel = ref(Number(route.query.week) || 0)
const tab = ref<'prep' | 'assignment'>(route.query.tab === 'assignment' ? 'assignment' : 'prep')
// Wait for the cohort to load before picking the current week, or it falls back to week 1.
watch([currentWeek, () => cohort.status.value, () => cls.status.value], ([w, st, cs]) => { if (!sel.value && st === 'ready' && (!isClub.value || cs === 'ready')) sel.value = w }, { immediate: true })
const weekRow = computed(() => c.value.weeks.find(w => w.week_number === sel.value))
const root = ref<HTMLElement>(); const panel = ref<HTMLElement>()
useReveal(root, () => cohort.status.value)

// Week detail: prep resources, sessions and assignments with this member's hand-in.
const detail = ref<any>(null); const loading = ref(false); const err = ref('')
async function loadWeek() {
  if (!weekRow.value) return
  loading.value = true; err.value = ''
  try { detail.value = (await api('weeks', { query: { id: weekRow.value.id } })).data } catch (e: any) { err.value = e.message } finally { loading.value = false }
}
watch(weekRow, async (w, old) => {
  if (!w) return
  router.replace({ query: { week: w.week_number, tab: tab.value } })
  await loadWeek()
  if (old) {
    const { gsap } = await import('gsap')
    gsap.fromTo(panel.value!, { opacity: 0, x: 16 }, { opacity: 1, x: 0, duration: .5, ease: 'expo.out' })
    if (innerWidth < 1024) panel.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
}, { immediate: true })
watch(tab, t => router.replace({ query: { week: sel.value, tab: t } }))

const isDone = (a: any) => !!a.my_submission_status && a.my_submission_status !== 'draft'

// "Continue" goes to the earliest hand-in still open up to this week; with none left, to this week's prep.
const nextUp = computed(() => {
  if (isClub.value) {
    const n = clubNext.value
    return n ? { week: n.weekNumber, tab: (n.kind === 'lesson' ? 'prep' : 'assignment') as 'prep' | 'assignment', id: n.id, label: n.title, kind: `Module ${n.weekNumber} ${n.kind === 'lesson' ? 'lesson and class test' : 'assignment'}` }
      : { week: currentWeek.value, tab: 'prep' as const, id: '', label: '', kind: '' }
  }
  const a = nextTask.value
  return a ? { week: a.week_number, tab: 'assignment' as const, id: a.id, label: a.title, kind: `Week ${a.week_number} hand-in` } : { week: currentWeek.value, tab: 'prep' as const, id: '', label: c.value.weeks.find(w => w.week_number === currentWeek.value)?.title ?? '', kind: `Week ${currentWeek.value} prep` }
})
async function goNext() {
  sel.value = nextUp.value.week; tab.value = nextUp.value.tab
  await new Promise(r => setTimeout(r, 400))
  document.getElementById(nextUp.value.id ? `a-${nextUp.value.id}` : 'week-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
const dueOf = (a: any) => a.due_at || a.due_effective || null
const open = (a: any) => dueOf(a) ? +new Date(dueOf(a)) > Date.now() : true
function dueText(a: any) {
  const due = dueOf(a)
  if (!due) return 'No deadline'
  const ms = +new Date(due) - Date.now(), d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5)
  return ms < 0 ? `Deadline passed (${fmtWhen(due)})` : `Due ${fmtWhen(due)} · ${d >= 1 ? `${d} day${d > 1 ? 's' : ''} left` : `${Math.max(h, 0)}h left`}`
}
const STATUS: Record<string, string> = { submitted: 'Handed in, waiting for review', in_review: 'Being reviewed', reviewed: 'Reviewed', approved: 'Approved', needs_revision: 'Sent back: please fix it and hand it in again', needs_changes: 'Changes requested' }
const editing = reactive<Record<string, boolean>>({})
async function retract(a: any) {
  if (!confirm(`Take back your hand-in for “${a.title}”? You can hand in again before the deadline.`)) return
  try { await api('submissions', { method: 'POST', body: { action: 'retract', assignmentId: a.id } }); toast('Hand-in taken back'); await Promise.all([loadWeek(), cohort.refresh()]) } catch (e: any) { toast(e.message) }
}
// The week's prep plays inside the Hub (HubPlayer), one item after another.
const playing = ref<number | null>(null)
watch(sel, () => { playing.value = null })
async function toggleRes(r: any) {
  try { await api('resources', { method: 'POST', body: { action: 'progress', id: r.id, done: !r.my_done } }); r.my_done = !r.my_done; toast(r.my_done ? 'Marked as done' : 'Unmarked') } catch (e: any) { toast(e.message) }
}
async function rsvp(s: any) {
  const going = s.my_rsvp_status !== 'going'
  try { await api('rsvps', { method: 'POST', body: { sessionId: s.id, status: going ? 'going' : 'cancelled' } }); s.my_rsvp_status = going ? 'going' : 'cancelled'; toast(going ? 'You’re going' : 'RSVP removed') } catch (e: any) { toast(e.message) }
}
const drafts = reactive<Record<string, { content: string; link: string; busy: boolean }>>({})
const draft = (id: string) => (drafts[id] ??= { content: '', link: '', busy: false })
async function handIn(a: any) {
  const d = draft(a.id)
  if (!d.content.trim() && !d.link.trim()) return toast('Write something or add a link first')
  d.busy = true
  try {
    // The API keeps fileUrl for files uploaded through the Hub, so a pasted link travels with the text.
    const content = [d.content.trim(), d.link.trim() && `Link: ${d.link.trim()}`].filter(Boolean).join('\n\n')
    const again = isDone(a)
    await api('submissions', { method: 'POST', body: { assignmentId: a.id, content } })
    toast(again ? `Resubmitted: ${a.title}` : `Handed in: ${a.title}`); d.content = ''; d.link = ''; editing[a.id] = false
    await Promise.all([loadWeek(), cohort.refresh(), isClub.value ? cls.refresh() : null])
  } catch (e: any) { toast(e.message) } finally { d.busy = false }
}
const resIcon = (t: string) => (t === 'video' ? 'play' : 'doc')
// Club: the two parts of each module, and what is in them.
const tabLabel = (t: string) => isClub.value ? (t === 'assignment' ? 'Assignment' : 'Lessons & class tests') : (t === 'assignment' ? 'Hand-ins' : 'Prep')
const lessonsOf = (dd: any) => (dd?.assignments ?? []).filter((a: any) => a.kind === 'lesson')
const tasksOf = (dd: any) => isClub.value ? (dd?.assignments ?? []).filter((a: any) => a.kind !== 'lesson') : (dd?.assignments ?? [])
const clubRow = (id: string) => clubModules.value.flatMap(m => [...m.lessons, ...m.assignments]).find((x: any) => x.id === id)
const CLUB_STATUS: Record<string, [string, string]> = { done: ['Done', 'bg-mint'], sent_back: ['Fix it', 'bg-coral/40'], submitted: ['Handed in', 'bg-sky/50'], locked: ['Locked', 'bg-white text-ink/45'], todo: ['To do', 'bg-sand'] }
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Curriculum" :title="inCohort ? `${unit} ${currentWeek} of ${isClub ? clubModules.length || totalWeeks : totalWeeks}` : 'The Cohort curriculum'"
      :lede="isClub ? 'Your guide to the 9 Club modules. Each one has lessons with a class test, then an assignment. They open one after another.' : 'From a problem you care about to a pitch on stage. Prep before each session, hand in after.'">
      <button v-if="inCohort && nextUp.label" class="group flex max-w-sm items-center gap-3 rounded-2xl bg-ink py-2.5 pl-4 pr-3 text-left text-white transition hover:bg-deep" @click="goNext">
        <span class="min-w-0"><span class="label-mono block text-white/50">Continue · {{ nextUp.kind }}</span><span class="block truncate text-sm font-medium">{{ nextUp.label }}</span></span>
        <HubIcon name="arrow" :size="18" class="shrink-0 transition-transform group-hover:translate-x-1" />
      </button>
    </HubHead>
    <!-- Honesty label (repo scan J): week 1 is final, later weeks are the draft plan until the team confirms each one. -->
    <p v-if="!isClub" class="mb-5 flex items-center gap-2 text-xs text-ink/50"><span class="rounded-full bg-sand px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wide">Draft</span> Week 1 details are final. Later weeks are the working plan — the team confirms each week as it arrives.</p>

    <HubState skeleton="list" :status="cohort.status.value" :error="cohort.error.value" :empty="!inCohort" empty-text="The curriculum opens when you’re admitted to a Cohort. The Club library is open to everyone." @retry="cohort.refresh()">
      <div class="grid items-start gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <ol class="card divide-y divide-ink/[.06] overflow-hidden" aria-label="Roadmap">
          <li v-for="w in c.weeks" :key="w.id" data-r>
            <button class="group flex w-full items-center gap-4 px-5 py-4 text-left transition" :class="sel === w.week_number ? 'bg-mint/60' : 'hover:bg-paper'" @click="sel = w.week_number">
              <span class="grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold"
                :class="w.items_total && w.items_done >= w.items_total ? 'bg-brand text-ink' : w.week_number === currentWeek ? 'bg-ink text-white' : 'bg-paper text-ink/60'">
                <HubIcon v-if="w.items_total && w.items_done >= w.items_total" name="check" :size="16" /><template v-else-if="isClub && clubMod(w.week_number)?.locked">🔒</template><template v-else>{{ w.week_number }}</template>
              </span>
              <span class="min-w-0 flex-1">
                <span v-if="isClub" class="block text-xs text-ink/45">Module {{ w.week_number }}</span>
                <span class="block text-[14px] font-medium leading-snug">{{ w.title }}</span>
                <span v-if="isClub && clubMod(w.week_number)" class="mt-0.5 block text-xs text-ink/50">{{ clubMod(w.week_number).lessons.length }} lesson{{ clubMod(w.week_number).lessons.length === 1 ? '' : 's' }} &amp; test{{ clubMod(w.week_number).lessons.length === 1 ? '' : 's' }}<template v-if="clubMod(w.week_number).assignments.length"> · assignment</template> · {{ clubMod(w.week_number).done }} of {{ clubMod(w.week_number).total }} done</span>
                <span v-else class="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-ink/50">
                  <template v-if="w.first_session_at">{{ fmtDate(w.first_session_at) }} · </template>{{ w.items_done }} of {{ w.items_total }} done
                  <span v-if="w.format && w.format !== 'webinar'" class="chip !py-0 text-[10px]" :class="w.format === 'masterclass' ? 'bg-sky' : 'bg-sand'">{{ w.format }}</span>
                </span>
              </span>
            </button>
          </li>
        </ol>

        <section id="week-panel" ref="panel" class="card scroll-mt-20 p-6 md:p-8 lg:sticky lg:top-8">
          <template v-if="weekRow">
            <p class="label-mono text-ink/45">{{ unit }} {{ weekRow.week_number }}<template v-if="weekRow.first_session_at"> · {{ fmtDate(weekRow.first_session_at) }}</template></p>
            <h2 class="mt-2 text-2xl font-medium leading-tight tracking-tight">{{ weekRow.title }}</h2>
            <p v-if="detail?.description" class="mt-2 text-[15px] text-ink/60">{{ detail.description }}</p>
            <div v-if="isClub && detail" class="mt-4">
              <p v-if="detail.prep_material" class="whitespace-pre-line rounded-2xl bg-paper p-4 text-sm"><span class="lbl mb-1 block">About this module</span>{{ detail.prep_material }}</p>
              <p class="mt-3 text-sm text-ink/60">In this module: <b>{{ lessonsOf(detail).length }} lesson{{ lessonsOf(detail).length === 1 ? '' : 's' }}</b>, each with a video and a <b>class test</b><template v-if="tasksOf(detail).length">, then <b>{{ tasksOf(detail).length === 1 ? 'an assignment' : `${tasksOf(detail).length} assignments` }}</b></template>.</p>
            </div>

            <!-- Sessions are shown up front, not behind a tab -->
            <div v-if="detail?.sessions?.length" class="mt-5 space-y-2">
              <div v-for="s in detail.sessions" :key="s.id" class="flex flex-wrap items-center gap-3 rounded-2xl p-4" :class="s.format === 'masterclass' ? 'bg-sand/60' : 'bg-sky/50'">
                <div class="min-w-0 flex-1">
                  <p class="label-mono text-ink/55">{{ s.format }} · {{ s.scope === 'network' ? 'open to everyone' : 'cohort only' }}</p>
                  <p class="mt-0.5 font-medium leading-snug">{{ s.title }}</p>
                  <p class="mt-1 flex flex-wrap gap-x-3 text-sm text-ink/60"><span class="inline-flex items-center gap-1"><HubIcon name="calendar" :size="13" />{{ fmtWhen(s.starts_at) }}</span><span class="inline-flex items-center gap-1"><HubIcon name="pin" :size="13" />{{ s.location || 'Online' }}</span></p>
                  <p v-if="detail.prep_material || detail.resources?.length" class="mt-1 text-xs text-ink/55">Before you come: finish the prep below.</p>
                </div>
                <div class="flex flex-wrap gap-2">
                  <template v-if="+new Date(s.starts_at) > Date.now()">
                    <button class="btn btn-sm" :class="s.my_rsvp_status === 'going' ? 'btn-brand' : 'btn-ink'" @click="rsvp(s)">{{ s.my_rsvp_status === 'going' ? 'Going ✓' : 'RSVP' }}</button>
                    <HubCalendar :event="{ ...s, week_number: weekRow.week_number }" small />
                  </template>
                  <a v-if="s.meeting_link" :href="s.meeting_link" target="_blank" rel="noopener" class="btn btn-sm btn-line">Join link</a>
                  <a v-if="s.recording_url" :href="s.recording_url" target="_blank" rel="noopener" class="btn btn-sm btn-line"><HubIcon name="play" :size="13" /> Recording</a>
                </div>
              </div>
            </div>

            <div class="tabs mt-6" role="tablist">
              <button v-for="t in (['prep', 'assignment'] as const)" :key="t" role="tab" class="tab" :aria-selected="tab === t" @click="tab = t">
                {{ tabLabel(t) }}
                <span v-if="t === 'assignment' && detail" class="opacity-50">{{ tasksOf(detail).filter(isDone).length }}/{{ tasksOf(detail).length }}</span>
                <span v-else-if="isClub && detail" class="opacity-50">{{ lessonsOf(detail).filter(isDone).length }}/{{ lessonsOf(detail).length }}</span>
              </button>
            </div>

            <p v-if="err" class="mt-5 rounded-2xl bg-coral/25 p-4 text-sm">{{ err }} <button class="underline" @click="loadWeek">Retry</button></p>
            <HubSkeleton v-else-if="loading && !detail" class="mt-5" variant="list" :rows="3" />
            <Transition v-else-if="detail" mode="out-in" enter-from-class="opacity-0 translate-y-2" leave-to-class="opacity-0" enter-active-class="transition duration-300" leave-active-class="transition duration-150">
              <div v-if="tab === 'prep' && isClub" :key="`l${sel}`" class="mt-5 space-y-3">
                <p v-if="!lessonsOf(detail).length" class="rounded-2xl bg-paper p-5 text-sm text-ink/55">No lessons in this module yet.</p>
                <article v-for="(a, i) in lessonsOf(detail)" :id="`a-${a.id}`" :key="a.id" class="scroll-mt-24 rounded-2xl bg-paper p-4">
                  <div class="flex items-start gap-3">
                    <span class="grid size-8 shrink-0 place-items-center rounded-full bg-white text-sm">{{ a.locked ? '🔒' : isDone(a) ? '✓' : i + 1 }}</span>
                    <div class="min-w-0 flex-1">
                      <h3 class="font-medium leading-snug">{{ a.title }}</h3>
                      <p v-if="a.brief" class="mt-1 text-sm text-ink/65">{{ a.brief }}</p>
                      <ol class="mt-3 grid gap-1.5 text-sm">
                        <li class="flex items-center gap-2"><HubIcon name="play" :size="13" class="text-deep" /> Watch the video<template v-if="a.watch_minutes"> ({{ a.watch_minutes }} min)</template></li>
                        <li class="flex items-center gap-2"><HubIcon name="check" :size="13" class="text-deep" /> Class test: multiple choice<template v-if="clubRow(a.id)?.score != null"> · you scored {{ clubRow(a.id).score }}%</template></li>
                        <li class="flex items-center gap-2"><HubIcon name="doc" :size="13" class="text-deep" /> Written answer and summary<template v-if="clubRow(a.id)?.mark != null"> · marked {{ clubRow(a.id).mark }}/5</template><template v-else-if="isDone(a)"> · waiting for a mark</template></li>
                      </ol>
                      <p v-if="a.locked" class="mt-3 text-sm text-ink/55">Opens when you finish “{{ a.locked_by }}”.</p>
                      <NuxtLink v-else :to="{ path: '/class', query: { lesson: a.id } }" class="btn btn-sm mt-3" :class="isDone(a) ? 'btn-line' : 'btn-ink'">{{ isDone(a) ? 'Open again' : a.my_opened_at ? 'Continue lesson' : 'Start lesson' }}</NuxtLink>
                    </div>
                    <span class="chip shrink-0" :class="CLUB_STATUS[clubRow(a.id)?.status]?.[1]">{{ CLUB_STATUS[clubRow(a.id)?.status]?.[0] ?? '' }}</span>
                  </div>
                </article>
                <NuxtLink :to="{ path: '/learn', query: { module: sel } }" class="inline-block text-sm font-medium text-deep underline underline-offset-4">Want more on this? See Learn more →</NuxtLink>
              </div>
              <div v-else-if="tab === 'prep'" :key="`p${sel}`" class="mt-5">
                <p v-if="!detail.resources?.length && !detail.prep_material" class="rounded-2xl bg-paper p-5 text-sm text-ink/55">No prep posted for this week yet.</p>
                <p v-if="detail.prep_material" class="mb-3 whitespace-pre-line rounded-2xl bg-paper p-4 text-sm">{{ detail.prep_material }}</p>
                <button v-if="detail.resources?.length" class="btn btn-ink mb-3" @click="playing = Math.max(0, detail.resources.findIndex((r: any) => !r.my_done))"><HubIcon name="play" :size="14" /> {{ detail.resources.some((r: any) => r.my_done) ? 'Continue prep' : 'Start prep' }} · {{ detail.resources.filter((r: any) => r.my_done).length }}/{{ detail.resources.length }}</button>
                <ul class="grid gap-2 sm:grid-cols-2">
                  <li v-for="r in detail.resources" :key="r.id" class="flex items-start gap-3 rounded-2xl bg-paper p-4">
                    <button class="grid size-9 shrink-0 place-items-center rounded-full transition hover:scale-110" :class="r.my_done ? 'bg-brand' : 'bg-white'" :aria-label="r.my_done ? 'Mark not done' : 'Mark done'" @click="toggleRes(r)">
                      <HubIcon :name="r.my_done ? 'check' : resIcon(r.resource_type)" :size="15" />
                    </button>
                    <button class="min-w-0 flex-1 text-left hover:underline" @click="playing = detail.resources.indexOf(r)"><span class="block text-sm font-medium leading-snug">{{ r.title }}</span><span class="text-xs capitalize text-ink/50">{{ r.resource_type || 'Resource' }}</span></button>
                    <button class="grid size-9 shrink-0 place-items-center rounded-full bg-white transition hover:scale-110" :aria-label="`Open ${r.title}`" @click="playing = detail.resources.indexOf(r)"><HubIcon name="play" :size="14" /></button>
                  </li>
                </ul>
              </div>
              <div v-else :key="`a${sel}`" class="mt-5 space-y-4">
                <p v-if="!tasksOf(detail).length" class="rounded-2xl bg-paper p-5 text-sm text-ink/55">{{ isClub ? 'No assignment in this module. Finish the lessons and class tests, then move on.' : 'Nothing to hand in this week.' }}</p>
                <article v-for="a in tasksOf(detail)" :id="`a-${a.id}`" :key="a.id" class="scroll-mt-24 rounded-2xl bg-paper p-4">
                  <div class="flex items-start gap-2"><h3 class="flex-1 font-medium">{{ a.title }}</h3><span v-if="a.pitch_section" class="chip bg-white">{{ a.pitch_section }}</span></div>
                  <p class="mt-1 whitespace-pre-line text-sm text-ink/65">{{ a.brief }}</p>
                  <p v-if="!(isClub && !a.due_at)" class="mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium" :class="!open(a) ? 'bg-coral/30' : 'bg-white'"><HubIcon name="clock" :size="12" />{{ dueText(a) }}</p>
                  <p v-if="a.locked" class="mt-3 rounded-xl bg-white p-3 text-sm text-ink/60">🔒 Opens when you finish this module's lessons and class tests (next: “{{ a.locked_by }}”).</p>
                  <HubLesson v-else-if="a.kind === 'lesson'" :lesson="a" @done="loadWeek(); cohort.refresh()" />
                  <template v-else>
                    <div v-if="isDone(a)" class="mt-3 rounded-xl p-3 text-sm" :class="a.my_submission_status === 'needs_revision' ? 'bg-coral/25' : 'bg-mint/70'">
                      <p class="flex flex-wrap items-center gap-2 font-medium"><HubIcon name="check" :size="15" /> {{ STATUS[a.my_submission_status] ?? 'Handed in' }}<span v-if="a.my_is_late" class="chip bg-coral/40">Late</span></p>
                      <p v-if="isClub && clubRow(a.id)?.mark != null" class="mt-1 text-ink/70">Marked {{ clubRow(a.id).mark }}/10</p>
                      <p v-if="a.my_review_comment" class="mt-2 text-ink/70">“{{ a.my_review_comment }}”</p>
                      <div v-if="!editing[a.id]" class="mt-3 flex flex-wrap gap-2">
                        <button class="btn btn-sm btn-ink" @click="draft(a.id).content = a.my_submission_content || ''; editing[a.id] = true">Hand in a new version</button>
                        <button v-if="a.my_submission_status === 'submitted' && open(a) && !a.my_review_comment" class="btn btn-sm btn-line" @click="retract(a)">Take back</button>
                      </div>
                      <p v-if="!editing[a.id]" class="mt-2 text-xs text-ink/55">You can hand in a new version as many times as you like. The team sees every version.</p>
                    </div>
                    <form v-if="(!isDone(a) && open(a)) || editing[a.id]" class="mt-3 space-y-2" @submit.prevent="handIn(a)">
                      <p v-if="editing[a.id]" class="text-xs text-ink/55">Your new version goes to the team to be marked. Your earlier versions are kept, and your first hand-in time still counts for the deadline.</p>
                      <p v-if="editing[a.id] && a.my_submission_status === 'approved'" class="rounded-xl bg-sand p-2.5 text-xs">This was already approved. A new version goes back to be marked again, and its points wait until it is marked.</p>
                      <textarea v-model="draft(a.id).content" rows="3" class="field resize-none bg-white" placeholder="Your answer, or a short note about what you’re handing in" />
                      <input v-model="draft(a.id).link" type="url" class="field bg-white" placeholder="Link to your doc, deck or sheet (optional)">
                      <div class="flex gap-2">
                        <button class="btn btn-sm btn-brand" :disabled="draft(a.id).busy">{{ draft(a.id).busy ? 'Sending…' : editing[a.id] ? 'Resubmit' : 'Hand in' }}</button>
                        <button v-if="editing[a.id]" type="button" class="btn btn-sm btn-line" @click="editing[a.id] = false">Cancel</button>
                      </div>
                    </form>
                    <p v-else-if="!isDone(a) && !open(a)" class="mt-3 rounded-xl bg-white p-3 text-sm text-ink/60">The deadline has passed. Talk to your mentor if you still want to hand this in.</p>
                  </template>
                </article>
              </div>
            </Transition>
          </template>
        </section>
      </div>
    </HubState>
    <HubPlayer v-if="!isClub && detail?.resources?.length" v-model="playing" :items="detail.resources" :title="`Week ${sel} prep`" @toggle="toggleRes" />
  </div>
</template>
