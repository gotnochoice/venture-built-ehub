<script setup lang="ts">
import { weeks } from '~/data/curriculum'

const route = useRoute(); const router = useRouter()
const { s, toggle } = useHub(); const toast = useToast()
const sel = ref(Number(route.query.week) || currentWeek)
const tab = ref<'prep' | 'session' | 'assignment'>((route.query.tab as any) || 'prep')
const week = computed(() => weeks[sel.value - 1])
const locked = (n: number) => n > currentWeek + 1
const player = ref<string | null>(null)
const file = ref<File | null>(null)
const detail = ref<HTMLElement>(); const root = ref<HTMLElement>()
useReveal(root)

watch([sel, tab], ([w, t]) => router.replace({ query: { week: w, tab: t } }))
watch(sel, async () => {
  const { gsap } = await import('gsap')
  gsap.fromTo(detail.value!, { opacity: 0, x: 16 }, { opacity: 1, x: 0, duration: .5, ease: 'expo.out' })
  if (innerWidth < 1024) detail.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
})
const prepDone = (n: number) => weeks[n - 1].prep.filter(p => s.value.watched.includes(`${n}:${p.title}`)).length
function submit() {
  if (!file.value) return
  if (!s.value.submitted.includes(sel.value)) s.value.submitted.push(sel.value)
  toast(`Week ${sel.value} handed in`); file.value = null
}
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Curriculum" :title="`Week ${currentWeek} of 12`" lede="Twelve weeks from a problem you care about to a pitch on stage. Prep before each session, hand in after.">
      <button class="btn btn-ink" @click="sel = currentWeek; tab = 'prep'">Continue week {{ currentWeek }} <HubIcon name="arrow" :size="16" /></button>
    </HubHead>

    <div class="grid items-start gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <ol class="card divide-y divide-ink/[.06] overflow-hidden" aria-label="Roadmap">
        <li v-for="w in weeks" :key="w.n" data-r>
          <button class="group flex w-full items-center gap-4 px-5 py-4 text-left transition" :disabled="locked(w.n)"
            :class="[sel === w.n ? 'bg-mint/60' : 'hover:bg-paper', locked(w.n) && 'cursor-not-allowed opacity-45']" @click="sel = w.n">
            <span class="grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold"
              :class="s.submitted.includes(w.n) ? 'bg-brand text-ink' : w.n === currentWeek ? 'bg-ink text-white' : 'bg-paper text-ink/60'">
              <HubIcon v-if="s.submitted.includes(w.n)" name="check" :size="16" /><HubIcon v-else-if="locked(w.n)" name="lock" :size="15" /><template v-else>{{ w.n }}</template>
            </span>
            <span class="min-w-0 flex-1">
              <span class="block text-[14px] font-medium leading-snug">{{ w.title }}</span>
              <span class="mt-0.5 flex items-center gap-2 text-xs text-ink/50">
                {{ w.date }}<template v-if="w.prep.length"> · {{ prepDone(w.n) }} of {{ w.prep.length }} prep done</template>
                <span v-if="w.kind" class="chip !py-0 text-[10px]" :class="w.kind === 'Grand Pitch' ? 'bg-sand' : 'bg-sky'">{{ w.kind }}</span>
              </span>
            </span>
          </button>
        </li>
      </ol>

      <section ref="detail" class="card scroll-mt-20 p-6 md:p-8 lg:sticky lg:top-8">
        <p class="label-mono text-ink/45">Week {{ week.n }} · {{ week.date }}</p>
        <h2 class="mt-2 text-2xl font-semibold leading-tight tracking-tight">{{ week.title }}</h2>
        <p class="mt-2 text-[15px] text-ink/60">{{ week.summary }}</p>

        <div class="tabs mt-6" role="tablist">
          <button v-for="t in (['prep', 'session', 'assignment'] as const)" :key="t" role="tab" class="tab capitalize" :aria-selected="tab === t" @click="tab = t">{{ t }}</button>
        </div>

        <Transition mode="out-in" enter-from-class="opacity-0 translate-y-2" leave-to-class="opacity-0" enter-active-class="transition duration-300" leave-active-class="transition duration-150">
          <div v-if="tab === 'prep'" :key="`p${week.n}`" class="mt-5">
            <p v-if="!week.prep.length" class="rounded-2xl bg-paper p-5 text-sm text-ink/55">No prep this week. Rest up.</p>
            <ul class="grid gap-2 sm:grid-cols-2">
              <li v-for="p in week.prep" :key="p.title">
                <button class="group flex h-full w-full items-start gap-3 rounded-2xl bg-paper p-4 text-left transition hover:bg-mint/60" @click="player = p.title">
                  <span class="grid size-9 shrink-0 place-items-center rounded-full transition group-hover:scale-110" :class="s.watched.includes(`${week.n}:${p.title}`) ? 'bg-brand' : 'bg-white'">
                    <HubIcon :name="s.watched.includes(`${week.n}:${p.title}`) ? 'check' : p.kind === 'video' ? 'play' : 'doc'" :size="15" />
                  </span>
                  <span><span class="block text-sm font-medium leading-snug">{{ p.title }}</span><span class="text-xs text-ink/50">{{ p.kind === 'video' ? 'Video' : 'Read' }} · {{ p.length }}</span></span>
                </button>
              </li>
            </ul>
          </div>
          <div v-else-if="tab === 'session'" :key="`s${week.n}`" class="mt-5 space-y-4">
            <div class="flex flex-wrap gap-2"><span class="chip"><HubIcon name="calendar" :size="13" /> {{ week.date }}, {{ week.session.time }}</span><span class="chip"><HubIcon name="pin" :size="13" /> {{ week.session.place }}</span><span class="chip">{{ week.session.format }}</span></div>
            <ol class="space-y-2"><li v-for="(o, i) in week.session.outline" :key="o" class="flex gap-3 text-sm"><span class="label-mono mt-0.5 text-brand">0{{ i + 1 }}</span>{{ o }}</li></ol>
            <button class="btn btn-sm" :class="s.rsvp.includes(`w${week.n}`) ? 'btn-brand' : 'btn-ink'" @click="toast(toggle('rsvp', `w${week.n}`) ? 'You’re going' : 'RSVP removed')">{{ s.rsvp.includes(`w${week.n}`) ? 'Going ✓' : 'RSVP' }}</button>
          </div>
          <div v-else :key="`a${week.n}`" class="mt-5">
            <h3 class="font-semibold">{{ week.assignment.title }}</h3>
            <p class="mt-1 text-sm text-ink/60">{{ week.assignment.brief }}</p>
            <p class="mt-3 text-xs text-ink/45">Due {{ week.assignment.due }}</p>
            <div v-if="s.submitted.includes(week.n)" class="mt-5 flex items-center gap-3 rounded-2xl bg-mint/70 p-4 text-sm"><HubIcon name="check" /> Submitted. A mentor will review it before the next session.</div>
            <form v-else class="mt-5 space-y-3" @submit.prevent="submit">
              <label class="flex cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-ink/20 p-4 text-sm transition hover:border-ink/50">
                <HubIcon name="doc" /><span class="flex-1 truncate">{{ file?.name ?? 'Attach your work (PDF, doc or link file)' }}</span>
                <input type="file" class="sr-only" @change="file = ($event.target as HTMLInputElement).files?.[0] ?? null">
              </label>
              <button class="btn btn-brand" :disabled="!file" :class="!file && 'opacity-40'">Hand in</button>
            </form>
          </div>
        </Transition>
      </section>
    </div>

    <HubModal :model-value="!!player" :title="player ?? ''" wide @update:model-value="player = null">
      <div class="grid aspect-video place-items-center rounded-2xl bg-ink text-white/60"><span class="flex items-center gap-2"><HubIcon name="play" /> Video player</span></div>
      <div class="mt-5 flex justify-end">
        <button class="btn" :class="s.watched.includes(`${week.n}:${player}`) ? 'btn-brand' : 'btn-ink'"
          @click="toast(toggle('watched', `${week.n}:${player}`) ? 'Marked as watched' : 'Unmarked'); player = null">
          {{ s.watched.includes(`${week.n}:${player}`) ? 'Watched ✓' : 'Mark as watched' }}
        </button>
      </div>
    </HubModal>
  </div>
</template>
