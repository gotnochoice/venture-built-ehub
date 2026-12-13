<script setup lang="ts">
const hubUrl = useRuntimeConfig().public.hubUrl as string
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

const cards = [
  { key: 'community', title: 'Learn and connect in the Community', sub: 'Open to students anywhere. No application, no cost, ever.',
    bullets: ['Network of student builders', 'Free self-paced Hub learning', 'Co-founder matching', 'First notice of events'],
    panel: 'bg-sky', ui: 'Builders chat', cta: { label: 'Join the Community', to: '/community' } },
  { key: 'club', title: 'Build every month in the Club', sub: 'A year-round home on campus at OAU. Short application, reviewed in a week.',
    bullets: ['Monthly hands-on builds', 'Full Hub access', 'Real problems and challenges', 'Priority path into the Cohort'],
    panel: 'bg-sand', ui: 'Monthly builds', cta: { label: 'Apply to the Club', to: '/apply' } },
  { key: 'cohort', title: 'Ship it in 12 weeks with the Cohort', sub: 'Our flagship, selective in-person programme, once a semester.',
    bullets: ['Weekly masterclasses', 'Test with real users', 'Mentors, operators, investors', 'Demo Day and the Grand Pitch'],
    panel: 'bg-brand', ui: '12-week timeline', cta: { label: 'Apply for the Cohort', to: '/apply' } },
  { key: 'hub', title: 'Keep everything in the Hub', sub: 'Learning, co-builders, events and your journey in one place.',
    bullets: ['Self-paced curriculum', 'Member directory', 'Events and sessions', 'My Journey and leaderboard'],
    panel: 'bg-sage', ui: 'Your Hub', cta: { label: 'Explore the Hub', to: hubUrl } },
  { key: 'problems', title: 'Pick a real problem to solve', sub: 'A researched, sourced list of problems across Africa. Pick one, go deep.',
    bullets: ['Fintech, agriculture, health', 'Education, logistics, energy', 'Cited data on every problem', 'Who is affected, and how much'],
    panel: 'bg-coral', ui: 'Problem board', cta: { label: 'Browse problems', to: '/problems-to-solve' } },
  { key: 'investors', title: 'Meet the people who fund it', sub: 'A curated list of funds and angels backing early-stage African founders.',
    bullets: ['Filter by stage and sector', 'Pre-seed to Series A', 'Focus areas at a glance', 'Read up before you reach out'],
    panel: 'bg-steel', ui: 'Investor network', cta: { label: 'Meet the investors', to: '/investor-network' } },
]

const root = ref<HTMLElement | null>(null)

useMotion(root, () => {
  const reduced = prefersReducedMotion()
  const items = gsap.utils.toArray<HTMLElement>('.stack-card')
  const inners = items.map(el => el.querySelector<HTMLElement>('.stack-inner')!)
  const whites = items.map(el => el.querySelector<HTMLElement>('.stack-white')!)

  // Earlier cards get pushed up and back as later ones arrive, leaving a strip of each on top.
  const mm = gsap.matchMedia()
  mm.add('(min-width: 768px) and (prefers-reduced-motion: no-preference)', () => {
    const st = ScrollTrigger.create({
      trigger: '.stack', start: 'top bottom', end: 'bottom top',
      onUpdate: () => {
        const vh = window.innerHeight
        const stick = vh * 0.1
        const prog = items.map(el => gsap.utils.clamp(0, 1, (vh - el.getBoundingClientRect().top) / (vh - stick)))
        items.forEach((_, i) => {
          let depth = 0
          for (let j = i + 1; j < items.length; j++) depth += prog[j]
          gsap.set(inners[i], { y: -depth * 11, scale: 1 - depth * 0.025 })
          gsap.set(whites[i], { backgroundColor: gsap.utils.interpolate('#ffffff', '#dcdedb', Math.min(1, depth * 0.6)) })
        })
      },
    })
    return () => st.kill()
  })

  /* ---------- live mini-UIs ---------- */
  const loops: gsap.core.Timeline[] = []
  const live = (key: string, build: (el: HTMLElement, tl: gsap.core.Timeline) => void) => {
    const el = root.value!.querySelector<HTMLElement>(`[data-ui="${key}"]`)
    if (!el) return
    const tl = gsap.timeline({ repeat: -1, paused: true, repeatDelay: 0.6 })
    build(el, tl)
    loops.push(tl)
    ScrollTrigger.create({ trigger: el, start: 'top bottom', end: 'bottom top', onToggle: s => (s.isActive ? tl.play() : tl.pause()) })
  }
  if (reduced) return

  live('community', (el, tl) => {
    const msgs = el.querySelectorAll('.msg')
    tl.set(msgs, { opacity: 0, y: 12 })
    msgs.forEach((m) => {
      tl.to(el.querySelector('.typing'), { opacity: 1, duration: 0.2 })
        .to(el.querySelector('.typing'), { opacity: 0, duration: 0.2 }, '+=0.6')
        .to(m, { opacity: 1, y: 0, duration: 0.45, ease: 'back.out(2)' })
    })
    tl.to({}, { duration: 1.6 }).to(msgs, { opacity: 0, duration: 0.3 })
  })

  live('club', (el, tl) => {
    const cur = el.querySelector('.cursor')
    const days = el.querySelectorAll<HTMLElement>('.day')
    const hop = [9, 16, 23]
    tl.set(cur, { x: 0, y: 0 })
    hop.forEach((d) => {
      const t = days[d - 1]
      tl.to(cur, { x: () => t.offsetLeft + t.offsetWidth * 0.5, y: () => t.offsetTop + t.offsetHeight * 0.55, duration: 0.8, ease: 'power2.inOut' })
        .to(t, { backgroundColor: '#014C2A', color: '#fff', duration: 0.2 })
        .to(cur, { scale: 0.85, duration: 0.1, yoyo: true, repeat: 1 }, '<')
    })
    tl.to({}, { duration: 1 }).to(hop.map(d => days[d - 1]), { backgroundColor: '#F2F4F1', color: 'rgba(10,31,20,0.5)', duration: 0.3 })
  })

  live('cohort', (el, tl) => {
    const bars = el.querySelectorAll('.bar')
    const now = el.querySelector('.now')
    tl.fromTo(bars, { xPercent: 12, opacity: 0.5 }, { xPercent: 0, opacity: 1, duration: 1.2, ease: 'power3.out', stagger: 0.15 })
      .fromTo(now, { left: '18%' }, { left: '78%', duration: 4, ease: 'none' }, 0)
      .to(bars, { xPercent: -10, duration: 1.2, ease: 'power2.inOut', stagger: 0.1 }, 2.6)
  })

  live('hub', (el, tl) => {
    const fills = el.querySelectorAll<HTMLElement>('.fill')
    const cur = el.querySelector('.cursor')
    const items = el.querySelectorAll<HTMLElement>('.nav-item')
    tl.set(fills, { scaleX: 0.05 })
    tl.to(cur, { x: () => items[2].offsetLeft + 20, y: () => items[2].offsetTop + 6, duration: 0.8, ease: 'power2.inOut' })
      .to(items[2], { backgroundColor: '#0A1F14', color: '#fff', duration: 0.2 })
      .to(fills, { scaleX: (i: number) => [0.78, 0.4, 0.12][i], duration: 1.4, ease: 'power3.out', stagger: 0.2 })
      .to({}, { duration: 1.2 })
      .to(items[2], { backgroundColor: '#F2F4F1', color: '#0A1F14', duration: 0.2 })
      .to(cur, { x: 0, y: 0, duration: 0.6, ease: 'power2.inOut' }, '<')
  })

  live('problems', (el, tl) => {
    const card = el.querySelector<HTMLElement>('.drag')!
    const target = el.querySelector<HTMLElement>('.slot')!
    const cur = el.querySelector('.cursor')
    tl.set([card, cur], { x: 0, y: 0, rotate: 0 })
      .to(cur, { x: () => card.offsetLeft + card.offsetWidth * 0.6, y: () => card.offsetTop + 10, duration: 0.7, ease: 'power2.inOut' })
      .to(card, { rotate: -4, scale: 1.04, boxShadow: '0 10px 24px rgba(10,31,20,0.18)', duration: 0.2 })
      .to([card], { x: () => target.offsetLeft - card.offsetLeft, y: () => target.offsetTop - card.offsetTop, duration: 1, ease: 'power2.inOut' })
      .to(cur, { x: () => target.offsetLeft + card.offsetWidth * 0.6, y: () => target.offsetTop + 10, duration: 1, ease: 'power2.inOut' }, '<')
      .to(card, { rotate: 0, scale: 1, boxShadow: '0 0 0 rgba(0,0,0,0)', duration: 0.25 })
      .to({}, { duration: 1.4 })
      .to(card, { opacity: 0, duration: 0.25 })
      .set(card, { x: 0, y: 0 })
      .to(card, { opacity: 1, duration: 0.25 })
  })

  live('investors', (el, tl) => {
    const chips = el.querySelectorAll<HTMLElement>('.chip')
    const rows = el.querySelectorAll<HTMLElement>('.inv')
    const cur = el.querySelector('.cursor')
    ;[1, 2, 4].forEach((c, k) => {
      tl.to(cur, { x: () => chips[c].offsetLeft + 14, y: () => chips[c].offsetTop + 6, duration: 0.7, ease: 'power2.inOut' })
        .to(chips, { backgroundColor: (i: number) => (i === c ? '#0A1F14' : '#F2F4F1'), color: (i: number) => (i === c ? '#fff' : '#0A1F14'), duration: 0.2 })
        .to(rows, { opacity: (i: number) => ((i + k) % 3 === 0 ? 0.35 : 1), y: (i: number) => ((i + k) % 3 === 0 ? 4 : 0), duration: 0.35, stagger: 0.04 }, '<')
        .to({}, { duration: 0.9 })
    })
  })
})
</script>

<template>
  <section id="programs" ref="root" class="relative bg-paper pb-[16vh] pt-[14vh]">
    <div class="gutter text-center">
      <p class="eyebrow-hand text-deep">Three pathways, one ecosystem</p>
      <h2 class="mx-auto mt-3 max-w-[18ch] text-[clamp(2rem,3.3vw,4.4rem)] font-medium">Everything around your building, handled</h2>
    </div>

    <div class="stack mt-[10vh]">
      <div v-for="(c, i) in cards" :key="c.key" class="stack-card mb-[4vh] px-4 md:sticky md:top-[10vh] md:mb-[14vh] md:px-0">
        <article class="stack-inner relative mx-auto grid origin-top overflow-hidden rounded-[clamp(16px,1.6vw,26px)] md:w-[min(1400px,58vw)] md:grid-cols-2 md:h-[min(62vh,30vw)] md:min-h-[440px]">
          <div class="stack-white flex flex-col bg-white p-6 md:p-[2.4vw]">
            <p class="font-hand text-[clamp(1.1rem,1.2vw,1.5rem)] text-ink/70">{{ i + 1 }}/{{ cards.length }}</p>
            <h3 class="mt-1 text-[clamp(1.3rem,1.5vw,2rem)] font-semibold tracking-tight">{{ c.title }}</h3>
            <p class="mt-2 max-w-sm text-[clamp(0.85rem,0.85vw,1.05rem)] leading-snug text-ink/75">{{ c.sub }}</p>
            <ul class="mt-auto max-w-sm divide-y divide-ink/10 pt-6 text-[clamp(0.75rem,0.75vw,0.95rem)]">
              <li v-for="b in c.bullets" :key="b" class="flex items-center gap-2.5 py-2"><span class="size-1.5 bg-ink" />{{ b }}</li>
            </ul>
            <CtaLink :to="c.cta.to" variant="ink" class="cta--sm mt-5">{{ c.cta.label }}</CtaLink>
          </div>

          <div class="flex p-[clamp(12px,1.2vw,20px)]" :class="c.panel">
            <div :data-ui="c.key" class="relative flex min-h-72 w-full flex-col overflow-hidden rounded-[clamp(10px,1vw,16px)] bg-white p-[clamp(14px,1.3vw,22px)] text-ink">
              <p class="text-[clamp(1rem,1.25vw,1.6rem)] font-medium leading-[1.05] text-ink/45">{{ c.ui }}</p>

              <template v-if="c.key === 'community'">
                <div class="mt-4 grid gap-2 text-[clamp(0.7rem,0.75vw,0.9rem)]">
                  <p class="msg max-w-[80%] rounded-2xl rounded-bl-sm bg-paper px-3 py-2">Anyone tried validating a campus food idea?</p>
                  <p class="msg ml-auto max-w-[80%] rounded-2xl rounded-br-sm bg-brand px-3 py-2">Talk to 10 vendors before you write code</p>
                  <p class="msg max-w-[80%] rounded-2xl rounded-bl-sm bg-paper px-3 py-2">Looking for a backend co-builder, DM me</p>
                  <p class="msg ml-auto max-w-[80%] rounded-2xl rounded-br-sm bg-mint px-3 py-2">Founder AMA is Thursday, 7pm</p>
                </div>
                <span class="typing mt-auto flex w-fit gap-1 rounded-full bg-paper px-3 py-2 opacity-0"><i v-for="n in 3" :key="n" class="size-1.5 rounded-full bg-ink/40" /></span>
              </template>

              <template v-else-if="c.key === 'club'">
                <div class="relative mt-4 grid grid-cols-7 gap-1.5">
                  <span v-for="d in 28" :key="d" class="day grid aspect-[1.3] place-items-center rounded-md text-[10px]"
                    :class="[7, 14, 21].includes(d) ? 'bg-sand text-ink' : 'bg-paper text-ink/50'">{{ d }}</span>
                  <span class="cursor"><svg viewBox="0 0 12 12"><path d="M1 1l9 4-4 1.2L4.8 10z" /></svg><b>You</b></span>
                </div>
                <p class="mt-auto pt-4 text-[11px] text-ink/60"><span class="mr-1.5 inline-block size-2 rounded-full bg-sand" />Club showcase · <span class="mx-1.5 inline-block size-2 rounded-full bg-deep" />Build sessions you joined</p>
              </template>

              <template v-else-if="c.key === 'cohort'">
                <div class="relative mt-4 flex-1 overflow-hidden text-[clamp(0.62rem,0.68vw,0.82rem)] font-medium">
                  <div class="grid gap-2 pt-2">
                    <div class="bar w-[44%] rounded-full bg-mint px-3 py-2">Foundations · wk 1–4</div>
                    <div class="bar ml-[30%] w-[42%] rounded-full bg-sky px-3 py-2">Business · wk 5–8</div>
                    <div class="bar ml-[58%] w-[42%] rounded-full bg-sand px-3 py-2">Funding &amp; pitch</div>
                    <div class="bar ml-[70%] w-[30%] rounded-full bg-deep px-3 py-2 text-white">Demo Day</div>
                  </div>
                  <span class="now absolute inset-y-0 w-px bg-ink"><span class="absolute -left-4 bottom-1 rounded-full bg-ink px-1.5 py-0.5 text-[9px] text-white">Now</span></span>
                </div>
                <div class="flex justify-between pt-2 font-mono text-[10px] text-ink/50"><span>WK 1</span><span>WK 4</span><span>WK 8</span><span>WK 12</span></div>
              </template>

              <template v-else-if="c.key === 'hub'">
                <div class="relative mt-4 grid grid-cols-[38%_1fr] gap-3 text-[clamp(0.62rem,0.68vw,0.82rem)]">
                  <ul class="grid content-start gap-1.5">
                    <li v-for="n in ['Dashboard', 'Learn', 'Directory', 'Events', 'Problems']" :key="n" class="nav-item rounded-md bg-paper px-2 py-1.5">{{ n }}</li>
                  </ul>
                  <div class="grid content-start gap-2">
                    <div v-for="m in ['Problem Validation', 'MVP Building', 'Fundraising Basics']" :key="m" class="rounded-lg bg-paper p-2.5">
                      <p class="font-semibold">{{ m }}</p>
                      <div class="mt-2 h-1.5 rounded bg-ink/10"><div class="fill h-1.5 origin-left rounded bg-brand" /></div>
                    </div>
                  </div>
                  <span class="cursor"><svg viewBox="0 0 12 12"><path d="M1 1l9 4-4 1.2L4.8 10z" /></svg><b>You</b></span>
                </div>
              </template>

              <template v-else-if="c.key === 'problems'">
                <div class="relative mt-4 grid flex-1 grid-cols-3 gap-2 text-[clamp(0.6rem,0.64vw,0.78rem)]">
                  <div v-for="col in ['Exploring', 'Validating', 'Building']" :key="col" class="flex flex-col gap-1.5 rounded-lg bg-paper p-1.5">
                    <p class="label-mono px-1 text-[9px] text-ink/50">{{ col }}</p>
                    <template v-if="col === 'Exploring'">
                      <div class="drag relative z-10 rounded-md bg-white p-2"><span class="mb-1 block h-1 w-6 rounded bg-coral" />MSMEs can't get credit</div>
                      <div class="rounded-md bg-white p-2"><span class="mb-1 block h-1 w-6 rounded bg-sky" />Clinic records on paper</div>
                    </template>
                    <template v-else-if="col === 'Validating'">
                      <div class="rounded-md bg-white p-2"><span class="mb-1 block h-1 w-6 rounded bg-lime" />Post-harvest losses</div>
                      <div class="slot h-10 rounded-md border border-dashed border-ink/15" />
                    </template>
                    <div v-else class="rounded-md bg-white p-2"><span class="mb-1 block h-1 w-6 rounded bg-sand" />Unreliable grid power</div>
                  </div>
                  <span class="cursor"><svg viewBox="0 0 12 12"><path d="M1 1l9 4-4 1.2L4.8 10z" /></svg><b>You</b></span>
                </div>
              </template>

              <template v-else>
                <div class="relative mt-4 text-[clamp(0.62rem,0.68vw,0.82rem)]">
                  <div class="flex flex-wrap gap-1.5">
                    <span v-for="(s, j) in ['All', 'Pre-seed', 'Seed', 'Series A', 'Angels']" :key="s" class="chip rounded-full px-3 py-1" :class="j === 0 ? 'bg-ink text-white' : 'bg-paper'">{{ s }}</span>
                  </div>
                  <div class="mt-3 grid grid-cols-2 gap-2">
                    <div v-for="n in ['VC fund', 'Angel network', 'Accelerator', 'Syndicate']" :key="n" class="inv rounded-lg bg-paper p-2.5">
                      <span class="grid size-6 place-items-center rounded-md bg-mint font-mono text-[9px]">{{ n.slice(0, 2).toUpperCase() }}</span>
                      <p class="mt-1.5 font-semibold">{{ n }}</p><p class="text-ink/50">Pre-seed · pan-African</p>
                    </div>
                  </div>
                  <span class="cursor"><svg viewBox="0 0 12 12"><path d="M1 1l9 4-4 1.2L4.8 10z" /></svg><b>You</b></span>
                </div>
              </template>
            </div>
          </div>
        </article>
      </div>
    </div>
  </section>
</template>

<style scoped>
.cursor { position: absolute; left: 0; top: 0; z-index: 20; display: flex; align-items: flex-start; gap: 2px; pointer-events: none; }
.cursor svg { width: 12px; height: 12px; fill: var(--color-ink); }
.cursor b { margin-top: 8px; border-radius: 999px; background: var(--color-ink); color: #fff; font-size: 9px; font-weight: 600; padding: 2px 7px; }
</style>
