<script setup lang="ts">
import data from '~/content/joinUs'

useHead({ title: data.meta.title, meta: [{ name: 'description', content: data.meta.description }] })
const { community, club, cohort } = data
// only the fields the panel takes, so the rest don't leak onto the DOM as attributes
const pick = (p: typeof community | typeof club | typeof cohort) =>
  ({ id: p.id, eyebrow: p.eyebrow, heading: p.heading, intro: p.intro, facts: p.facts, tabs: p.tabs, cta: p.cta })
</script>

<template>
  <div>
    <PageHero eyebrow="Three ways in" :title="data.hero.title" :sub="data.hero.subtitle"
      :labels="['Community', 'Club', 'Cohort', 'Free for all']">
      <template #actions>
        <a v-for="(j, i) in data.hero.jumpLinks" :key="j.href" :href="j.href"
          class="inline-flex h-11 items-center gap-2 rounded-full border border-ink/20 bg-white pl-1.5 pr-4 text-sm font-medium transition hover:border-ink">
          <span class="grid size-8 place-items-center rounded-full text-xs" :class="['bg-brand-300', 'bg-sand', 'bg-coral'][i]">0{{ i + 1 }}</span>{{ j.label }}
        </a>
      </template>
      <p class="font-hand text-[clamp(1.3rem,1.5vw,1.9rem)] text-deep">{{ data.hero.note }}</p>
    </PageHero>

    <PathwayPanel v-bind="pick(community)" num="01" color="bg-brand-300"
      :panels="{ inside: community.whatsInside, join: community.howToJoin }" />
    <PathwayPanel v-bind="pick(club)" num="02" color="bg-sand"
      :panels="{ inside: club.whatsInside, join: club.howToJoin }" />
    <PathwayPanel v-bind="pick(cohort)" num="03" color="bg-coral"
      :panels="{ structure: cohort.structure, timeline: cohort.timeline, join: cohort.howToJoin }" />

    <section class="bg-grid px-5 py-[12vh] text-center">
      <p class="mx-auto max-w-[52ch] text-[clamp(1rem,1.15vw,1.4rem)] font-medium text-ink/75">{{ data.homepagePathways.footnote }}</p>
      <p class="mt-3 font-hand text-[clamp(1.4rem,1.7vw,2.1rem)] text-deep">{{ data.homepagePathways.tagline }}</p>
    </section>
  </div>
</template>
