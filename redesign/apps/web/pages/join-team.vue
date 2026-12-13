<script setup lang="ts">
import data from '~/content/joinTeam'

useHead({ title: data.meta.title, meta: [{ name: 'description', content: data.meta.description }] })
</script>

<template>
  <div>
    <PageHero :eyebrow="data.hero.eyebrow" :title="data.hero.title" :sub="data.hero.subtitle.join(' ')"
      :labels="['Growth', 'Community', 'Hub', 'Run by students']">
      <template #actions>
        <CtaLink v-for="(c, i) in data.hero.ctas" :key="c.href" :to="c.href" :variant="i ? 'ghost' : 'ink'">{{ c.label }}</CtaLink>
      </template>
    </PageHero>

    <ProseBlock :id="data.whoWereLookingFor.id" :heading="data.whoWereLookingFor.heading" :body="data.whoWereLookingFor.body" />

    <section :id="data.openRoles.id" class="bg-grid scroll-mt-20 px-5 py-[14vh] md:px-[8.7%]">
      <div class="md:px-[2vw]">
        <SectionHead :eyebrow="data.openRoles.eyebrow" :heading="data.openRoles.heading" />
        <NumberCards class="mt-10" cols="md:grid-cols-3" :colors="['bg-lime', 'bg-coral', 'bg-sky']"
          :items="data.openRoles.roles.map(r => ({ number: r.number, title: r.title, body: r.description }))" />
      </div>
    </section>

    <section class="px-5 py-[8vh] md:px-[1.6vw]">
      <div class="grid items-end gap-6 rounded-[clamp(16px,1.4vw,24px)] bg-brand p-6 md:grid-cols-[1fr_auto] md:p-[3vw]">
        <div>
          <h2 class="max-w-[16ch] text-[clamp(2rem,3.3vw,4.4rem)] font-medium leading-[1]">{{ data.howToApply.heading }}</h2>
          <p class="mt-4 max-w-[46ch] text-[clamp(1rem,1.15vw,1.4rem)] font-medium">{{ data.howToApply.body }}</p>
        </div>
        <CtaLink :to="data.howToApply.cta.href" variant="ink">{{ data.howToApply.cta.label.replace(' →', '') }}</CtaLink>
      </div>
    </section>
  </div>
</template>
