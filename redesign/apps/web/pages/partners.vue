<script setup lang="ts">
import { gsap } from 'gsap'
import data from '~/content/partners'

useHead({ title: data.meta.title, meta: [{ name: 'description', content: data.meta.description }] })

const pf = data.partnerForm
// The live form is one page; here it reads as two short steps.
const sections = [
  { number: '01', title: 'About you', fields: pf.fields },
  {
    number: '02', title: 'How you would help',
    fields: [
      { id: pf.helpGroup.id, label: pf.helpGroup.label.replace(/\*$/, ''), type: 'checkbox-group', required: true, options: pf.helpGroup.options, other: pf.helpGroup.other },
      { id: pf.needsGroup.id, label: pf.needsGroup.label, optionalTag: pf.needsGroup.optionalTag, type: 'checkbox-group', required: false, options: pf.needsGroup.options, other: pf.needsGroup.other },
      { id: pf.consent.communicationsCheckbox.id, type: 'checkbox', label: pf.consent.communicationsNote, checkboxLabel: pf.consent.communicationsCheckbox.label, required: true },
      { id: pf.consent.dataStorageCheckbox.id, type: 'checkbox', label: pf.consent.dataStorageNote, checkboxLabel: pf.consent.dataStorageCheckbox.label, required: true },
    ],
  },
]
const model = reactive<Record<string, any>>({})

/** Posts to the live partner pipeline: club/api/partners/submit.js. */
async function send(m: Record<string, any>) {
  await postForm('/partners/submit', {
    firstName: m.firstName, lastName: m.lastName, email: m.email,
    organizationName: m.organizationName, roleTitle: m.roleTitle,
    helpTypes: m.helpGrid ?? [], helpTypesOther: m.helpOther,
    needsFromUs: m.needsGrid ?? [], needsFromUsOther: m.needsOther,
    agreedToCommunications: !!m.agreedToCommunications, agreedToDataStorage: !!m.agreedToDataStorage,
  })
}

const paths = ref<HTMLElement | null>(null)
useMotion(paths, () => {
  if (prefersReducedMotion()) return
  gsap.from('.mp-card', { y: 90, opacity: 0, rotate: (i: number) => (i ? 4 : -4), duration: 1.1, ease: 'expo.out', stagger: 0.12, scrollTrigger: { trigger: paths.value, start: 'top 80%' } })
})
</script>

<template>
  <div>
    <PageHero :eyebrow="data.hero.eyebrow" :title="data.hero.title" :sub="data.hero.subtitle"
      :labels="['Mentors', 'Operators', 'Investors', 'Partners']">
      <template #actions>
        <CtaLink v-for="(c, i) in data.hero.ctas" :key="c.href" :to="c.href" :variant="i ? 'ghost' : 'ink'">{{ c.label }}</CtaLink>
      </template>
    </PageHero>

    <ProseBlock :id="data.mentors.id" :heading="data.mentors.heading" :body="data.mentors.body">
      <p class="font-hand text-[clamp(1.4rem,1.7vw,2.1rem)] leading-tight text-deep">{{ data.mentors.emphasis }}</p>
    </ProseBlock>

    <section :id="data.mentorPaths.id" ref="paths" class="scroll-mt-20 px-5 pb-[14vh] md:px-[8.7%]">
      <div class="grid gap-[clamp(8px,0.7vw,14px)] md:grid-cols-2 md:px-[2vw]">
        <article v-for="(p, i) in data.mentorPaths.paths" :key="p.title"
          class="mp-card relative flex min-h-[min(70vh,40vw)] flex-col overflow-hidden rounded-[clamp(16px,1.4vw,24px)] p-6 md:p-[2.2vw]"
          :class="i ? 'bg-sky' : 'bg-lime'">
          <span class="pointer-events-none absolute -bottom-[6%] -right-[2%] text-[clamp(12rem,22vw,30rem)] font-semibold leading-[0.8] tracking-[-0.08em] text-white">{{ i + 1 }}</span>
          <p class="relative label-mono">{{ p.eyebrow }}</p>
          <h3 class="relative mt-3 max-w-[12ch] text-[clamp(1.9rem,2.8vw,3.6rem)] font-medium leading-[1]">{{ p.title }}</h3>
          <p class="relative mt-4 max-w-[40ch] text-[clamp(0.95rem,1vw,1.2rem)] font-medium leading-snug text-ink/80">{{ p.body }}</p>
          <CtaLink :to="p.cta.href" variant="ink" class="relative mt-auto self-start pt-8">{{ p.cta.label }}</CtaLink>
        </article>
      </div>
    </section>

    <section :id="data.howYouHelp.id" class="bg-grid scroll-mt-20 px-5 py-[14vh] md:px-[8.7%]">
      <div class="md:px-[2vw]">
        <SectionHead :eyebrow="data.howYouHelp.eyebrow" :heading="data.howYouHelp.heading" :intro="data.howYouHelp.intro" />
        <NumberCards class="mt-10" :items="data.howYouHelp.items" cols="md:grid-cols-3" :colors="['bg-coral', 'bg-sand', 'bg-brand-300']" />
        <p class="mt-6 font-hand text-[clamp(1.2rem,1.4vw,1.7rem)] text-ink/70">{{ data.howYouHelp.footnote }}</p>
      </div>
    </section>

    <ProseBlock :id="data.partnersIntro.id" :heading="data.partnersIntro.heading" :body="data.partnersIntro.body" dark />

    <section :id="data.waysToGetInvolved.id" class="scroll-mt-20 px-5 py-[14vh] md:px-[8.7%]">
      <div class="md:px-[2vw]">
        <SectionHead :eyebrow="data.waysToGetInvolved.eyebrow" :heading="data.waysToGetInvolved.heading" :intro="data.waysToGetInvolved.intro" />
        <NumberCards class="mt-10" :items="data.waysToGetInvolved.roles" />
        <div class="mt-[clamp(8px,0.7vw,14px)] grid place-items-center rounded-[clamp(12px,1vw,18px)] border border-dashed border-ink/25 px-6 py-12 text-center">
          <p class="font-hand text-[clamp(1.3rem,1.5vw,1.9rem)] text-ink/60">{{ data.partnerLogosPlaceholder }}</p>
        </div>
      </div>
    </section>

    <section :id="pf.id" class="bg-grid scroll-mt-20 px-5 py-[14vh] md:px-[8.7%]">
      <div class="md:px-[2vw]">
        <SectionHead :eyebrow="pf.eyebrow" :heading="pf.heading" :intro="pf.intro" />
        <FormStepForm class="mt-10" :sections="sections" :submit-label="pf.submitLabel" :errors="pf.errors" :model="model" :send="send" />
      </div>
    </section>
  </div>
</template>
