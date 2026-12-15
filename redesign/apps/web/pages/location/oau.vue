<script setup lang="ts">
import { gsap } from 'gsap'
import data from '~/content/oau'

useHead({ title: data.meta.title, meta: [{ name: 'description', content: data.meta.description }] })

const root = ref<HTMLElement | null>(null)
const tab = ref(0)
const panel = ref<HTMLElement | null>(null)
const pick = async (i: number) => {
  if (i === tab.value) return
  await gsap.to(panel.value, { y: -16, opacity: 0, duration: 0.2, ease: 'power2.in' })
  tab.value = i
  await nextTick()
  gsap.fromTo(panel.value, { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, ease: 'expo.out' })
}

useMotion(root, () => {
  if (prefersReducedMotion()) return
  // vision / mission cards open out from the middle
  gsap.fromTo('.vm-card', { clipPath: 'inset(30% 20% 30% 20% round 24px)' }, {
    clipPath: 'inset(0% 0% 0% 0% round 0px)', ease: 'none', stagger: 0.1,
    scrollTrigger: { trigger: '.vm', start: 'top 90%', end: 'top 35%', scrub: true },
  })
  // the "you might..." lines light up one by one as you scroll past
  gsap.fromTo('.poss', { opacity: 0.15 }, { opacity: 1, stagger: 0.5, ease: 'none', scrollTrigger: { trigger: '.poss-wrap', start: 'top 75%', end: 'bottom 45%', scrub: true } })
  // timeline: the rail draws across, phases pop on it
  gsap.from('.tl-rail', { scaleX: 0, transformOrigin: '0% 50%', ease: 'none', scrollTrigger: { trigger: '.tl', start: 'top 75%', end: 'top 30%', scrub: true } })
  gsap.from('.tl-dot', { scale: 0, duration: 0.5, ease: 'back.out(3)', stagger: 0.25, scrollTrigger: { trigger: '.tl', start: 'top 65%' } })
  gsap.from('.tl-card', { y: 50, opacity: 0, duration: 0.9, ease: 'expo.out', stagger: 0.15, scrollTrigger: { trigger: '.tl', start: 'top 65%' } })
})
</script>

<template>
  <div ref="root">
    <PageHero :eyebrow="data.hero.eyebrow" :title="data.hero.title.join(' ')" :sub="data.hero.subtitle"
      :labels="['Obafemi Awolowo University', 'Ile-Ife', 'Founding chapter', '12 weeks']">
      <template #actions>
        <template v-for="(c, i) in data.hero.ctas" :key="c.label">
          <CtaLink v-if="c.href" :to="c.href" :variant="i ? 'ghost' : 'ink'">{{ c.label }}</CtaLink>
          <span v-else class="inline-flex h-10 cursor-not-allowed items-center rounded-full border border-dashed border-ink/30 px-4 text-sm text-ink/50" :title="c.disabledTitle">{{ c.label }} · {{ c.disabledTitle }}</span>
        </template>
      </template>
    </PageHero>

    <section class="vm grid gap-[clamp(8px,0.7vw,14px)] px-5 pb-[10vh] md:grid-cols-2 md:px-[1.6vw]">
      <article v-for="(v, k) in [data.visionMission.vision, data.visionMission.mission]" :key="v.heading"
        class="vm-card flex min-h-[60vh] flex-col justify-between p-6 md:p-[2.4vw]" :class="k ? 'bg-deep text-white' : 'bg-brand'">
        <p class="eyebrow-hand">{{ v.heading }}</p>
        <p class="max-w-[24ch] text-[clamp(1.6rem,2.4vw,3.2rem)] font-medium leading-[1.08]">{{ v.body }}</p>
      </article>
    </section>

    <ProseBlock :id="data.whoWeAre.id" :heading="data.whoWeAre.heading" :body="data.whoWeAre.body.slice(0, -1)">
      <p class="font-hand text-[clamp(1.5rem,1.8vw,2.3rem)] leading-tight text-deep">{{ data.whoWeAre.body.at(-1) }}</p>
    </ProseBlock>

    <section :id="data.whoIsItFor.id" class="bg-ink px-5 py-[14vh] text-white md:px-[8.7%]">
      <div class="grid gap-10 md:grid-cols-[33%_1fr] md:px-[2vw]">
        <div>
          <h2 class="max-w-[12ch] text-[clamp(2rem,3.3vw,4.4rem)] font-medium leading-[1]">{{ data.whoIsItFor.heading }}</h2>
          <div class="mt-6 grid max-w-[40ch] gap-4 text-white/70">
            <p v-for="p in data.whoIsItFor.body" :key="p">{{ p }}</p>
          </div>
        </div>
        <div class="poss-wrap">
          <p v-for="p in data.whoIsItFor.possibilities" :key="p" class="poss text-[clamp(2rem,3.6vw,4.8rem)] font-medium leading-[1.05]">{{ p }}</p>
          <p class="mt-8 text-[clamp(1.1rem,1.4vw,1.8rem)]">{{ data.whoIsItFor.applyNote.lead }}<strong class="text-brand-300">{{ data.whoIsItFor.applyNote.emphasis }}</strong></p>
          <div class="mt-6 grid max-w-[52ch] gap-4 text-white/70">
            <p v-for="p in data.whoIsItFor.closing" :key="p">{{ p }}</p>
          </div>
        </div>
      </div>
    </section>

    <section :id="data.programStructure.id" class="bg-grid scroll-mt-20 px-5 py-[14vh] md:px-[8.7%]">
      <div class="md:px-[2vw]">
        <SectionHead :eyebrow="data.programStructure.eyebrow" :heading="data.programStructure.heading" :intro="data.programStructure.intro" />
        <NumberCards class="mt-10" :items="data.programStructure.cards" />
        <p class="mt-8 max-w-[60ch] font-hand text-[clamp(1.3rem,1.5vw,1.9rem)] leading-tight text-ink/70">{{ data.programStructure.footnote }}</p>
      </div>
    </section>

    <section :id="data.programTimeline.id" class="tl scroll-mt-20 px-5 py-[14vh] md:px-[8.7%]">
      <div class="md:px-[2vw]">
        <SectionHead :eyebrow="data.programTimeline.eyebrow" :heading="data.programTimeline.heading" :intro="data.programTimeline.intro" />
        <div class="relative mt-14">
          <div class="tl-rail absolute left-0 right-0 top-[7px] hidden h-px bg-ink/30 md:block" />
          <ol class="grid gap-6 md:grid-cols-3">
            <li v-for="(p, i) in data.programTimeline.phases" :key="p.number" class="relative">
              <span class="tl-dot relative z-10 block size-[15px] rounded-full ring-4 ring-paper" :class="['bg-brand', 'bg-sand', 'bg-coral'][i]" />
              <div class="tl-card mt-6 rounded-[clamp(12px,1vw,18px)] bg-white p-[clamp(14px,1.2vw,22px)]">
                <p class="font-hand text-[1.5rem] text-deep">Phase {{ p.number }}</p>
                <h3 class="mt-2 text-[clamp(1.3rem,1.6vw,2rem)] font-semibold tracking-tight">{{ p.title }}</h3>
                <p class="mt-2 text-[clamp(0.9rem,0.95vw,1.1rem)] leading-relaxed text-ink/70">{{ p.body }}</p>
              </div>
            </li>
          </ol>
        </div>
      </div>
    </section>

    <section :id="data.process.id" class="bg-grid scroll-mt-20 px-5 py-[14vh] md:px-[8.7%]">
      <div class="grid gap-8 md:grid-cols-[33%_1fr] md:px-[2vw]">
        <div>
          <p class="eyebrow-hand text-deep">How to join</p>
          <div class="mt-4 flex flex-wrap gap-1.5 md:flex-col md:items-start" role="tablist">
            <button v-for="(s, i) in data.process.steps" :key="s.id" type="button" role="tab" :aria-selected="tab === i"
              class="flex items-center gap-3 rounded-full py-1.5 pl-1.5 pr-5 text-[clamp(1.1rem,1.4vw,1.8rem)] font-medium transition"
              :class="tab === i ? 'bg-ink text-white' : 'text-ink/45 hover:text-ink'" @click="pick(i)">
              <span class="grid size-9 place-items-center rounded-full text-sm" :class="tab === i ? 'bg-brand text-ink' : 'border border-ink/20'">0{{ i + 1 }}</span>{{ s.tab }}
            </button>
          </div>
        </div>
        <div ref="panel" class="grid overflow-hidden rounded-[clamp(16px,1.4vw,24px)] bg-white md:grid-cols-[1fr_40%]">
          <div class="p-6 md:p-[2.4vw]">
            <h3 class="text-[clamp(1.8rem,2.4vw,3rem)] font-medium">{{ data.process.steps[tab]!.heading }}</h3>
            <div class="mt-4 grid gap-3 text-[clamp(0.95rem,1vw,1.2rem)] leading-relaxed text-ink/75">
              <p v-for="p in data.process.steps[tab]!.body" :key="p">{{ p }}</p>
            </div>
          </div>
          <div class="relative grid min-h-[14rem] place-items-center overflow-hidden p-6" :class="['bg-lime', 'bg-sky', 'bg-brand'][tab]">
            <span class="pointer-events-none absolute -bottom-[10%] -right-[4%] text-[clamp(10rem,16vw,22rem)] font-semibold leading-[0.8] tracking-[-0.08em] text-white">0{{ tab + 1 }}</span>
            <p class="relative max-w-[16ch] text-center font-hand text-[clamp(1.5rem,1.9vw,2.4rem)] leading-tight">{{ data.process.steps[tab]!.caption }}</p>
          </div>
        </div>
      </div>
    </section>

    <section :id="data.community.id" class="px-5 py-[8vh] md:px-[1.6vw]">
      <div class="grid items-end gap-6 rounded-[clamp(16px,1.4vw,24px)] bg-lime p-6 md:grid-cols-[1fr_auto] md:p-[3vw]">
        <div>
          <p class="eyebrow-hand">{{ data.community.eyebrow }}</p>
          <h2 class="mt-2 max-w-[20ch] text-[clamp(1.9rem,3vw,4rem)] font-medium leading-[1.02]">{{ data.community.heading }}</h2>
          <div class="mt-4 grid max-w-[56ch] gap-3 font-medium">
            <p v-for="p in data.community.body" :key="p">{{ p }}</p>
          </div>
        </div>
        <span class="inline-flex h-11 cursor-not-allowed items-center rounded-full border border-dashed border-ink/40 px-5 text-sm" :title="data.community.cta.disabledTitle">{{ data.community.cta.label }} · {{ data.community.cta.disabledTitle }}</span>
      </div>
    </section>
  </div>
</template>
