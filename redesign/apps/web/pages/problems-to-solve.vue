<script setup lang="ts">
import data, { type Problem } from '@vb/content/problems'

useHead({ title: data.meta.title, meta: [{ name: 'description', content: data.meta.description }] })

const tone: Record<string, string> = {
  fintech: 'bg-brand-300', agriculture: 'bg-lime', healthcare: 'bg-coral',
  education: 'bg-sky', logistics: 'bg-sand', energy: 'bg-steel',
}
const match = (p: Problem, f: string, q: string) =>
  (f === 'all' || p.sector === f) &&
  (!q || `${p.title} ${p.sectorLabel} ${p.affected} ${p.searchKeywords} ${p.stats}`.toLowerCase().includes(q))
</script>

<template>
  <div>
    <PageHero :eyebrow="data.hero.eyebrow" :title="data.hero.title" :sub="data.hero.subtitle"
      :labels="['Fintech', 'Agriculture', 'Healthcare', 'Energy']">
      <template #actions>
        <CtaLink v-for="(c, i) in data.hero.ctas" :key="c.href" :to="c.href" :variant="i ? 'ghost' : 'ink'">{{ c.label }}</CtaLink>
      </template>
    </PageHero>

    <section id="problems" class="bg-grid relative px-5 pb-[14vh] md:px-[8.7%]">
      <div class="md:px-[2vw]">
        <FilterGrid :items="data.problems" :filters="data.filters" :placeholder="data.search.placeholder"
          :noun="data.countLabel" :empty="data.emptyState" :match="match" :item-key="(p: Problem) => p.title">
          <template #default="{ item, index }">
            <article class="group flex h-full flex-col overflow-hidden rounded-[clamp(12px,1vw,18px)] bg-white transition-shadow duration-300 hover:shadow-[0_24px_50px_-28px_rgba(10,31,20,0.45)]">
              <div class="relative flex h-[clamp(110px,8vw,150px)] items-start justify-between overflow-hidden p-4" :class="tone[item.sector]">
                <span class="label-mono rounded-full bg-white px-2 py-0.5">{{ item.sectorLabel }}</span>
                <span class="absolute -bottom-[18%] right-2 text-[clamp(6rem,8vw,10rem)] font-semibold leading-none tracking-[-0.08em] text-white transition-transform duration-700 ease-[cubic-bezier(.22,1,.36,1)] group-hover:-translate-y-3">{{ String(data.problems.indexOf(item) + 1).padStart(2, "0") }}</span>
              </div>
              <div class="flex flex-1 flex-col p-[clamp(14px,1.2vw,22px)]">
                <h3 class="text-[clamp(1.1rem,1.3vw,1.6rem)] font-semibold leading-tight tracking-tight">{{ item.title }}</h3>
                <p class="mt-3 text-[clamp(0.82rem,0.85vw,1rem)] leading-relaxed text-ink/70">{{ item.stats }}</p>
                <div class="mt-auto border-t border-ink/10 pt-3">
                  <p class="label-mono text-ink/50">{{ data.cardLabels.affected }}</p>
                  <p class="mt-1 font-hand text-[clamp(1.05rem,1.15vw,1.4rem)] leading-tight">{{ item.affected }}</p>
                </div>
              </div>
            </article>
          </template>
        </FilterGrid>
        <p class="mx-auto mt-12 max-w-[70ch] text-center text-sm text-ink/55">{{ data.disclaimer }}</p>
      </div>
    </section>
  </div>
</template>
