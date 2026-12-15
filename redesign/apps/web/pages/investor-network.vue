<script setup lang="ts">
import data, { type Investor } from '@vb/content/investors'

useHead({ title: data.meta.title, meta: [{ name: 'description', content: data.meta.description }] })

const palette = ['bg-brand-300', 'bg-sand', 'bg-sky', 'bg-coral', 'bg-lime', 'bg-steel', 'bg-sage']
const stageLabel: Record<string, string> = { 'pre-seed': 'Pre-Seed', 'seed': 'Seed', 'series-a': 'Series A', 'angel': 'Angel' }
const match = (v: Investor, f: string, q: string) =>
  (f === 'all' || v.stages.includes(f as Investor['stages'][number])) &&
  (!q || `${v.name} ${v.type} ${v.focus} ${v.blurb} ${v.searchKeywords}`.toLowerCase().includes(q))
const external = (h: string) => /^https?:/.test(h)
</script>

<template>
  <div>
    <PageHero :eyebrow="data.hero.eyebrow" :title="data.hero.title" :sub="data.hero.subtitle"
      :labels="['Pre-Seed', 'Seed', 'Series A', 'Angel']">
      <template #actions>
        <CtaLink v-for="(c, i) in data.hero.ctas" :key="c.href" :to="c.href" :variant="i ? 'ghost' : 'ink'">{{ c.label }}</CtaLink>
      </template>
    </PageHero>

    <section id="investors" class="bg-grid relative px-5 pb-[14vh] md:px-[8.7%]">
      <div class="md:px-[2vw]">
        <FilterGrid :items="data.investors" :filters="data.filters" :placeholder="data.search.placeholder"
          :noun="data.countLabel" :empty="data.emptyState" :match="match" :item-key="(v: Investor) => v.name"
          cols="sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          <template #default="{ item, index }">
            <article class="group flex h-full flex-col rounded-[clamp(12px,1vw,18px)] bg-white p-[clamp(14px,1.2vw,22px)] transition-shadow duration-300 hover:shadow-[0_24px_50px_-28px_rgba(10,31,20,0.45)]">
              <div class="flex items-start gap-3">
                <span class="grid size-[clamp(44px,3.4vw,60px)] shrink-0 place-items-center rounded-[30%] text-[clamp(0.95rem,1vw,1.2rem)] font-semibold transition-[border-radius] duration-500 group-hover:rounded-full" :class="palette[data.investors.indexOf(item) % palette.length]">{{ item.initials }}</span>
                <div class="min-w-0">
                  <h3 class="text-[clamp(1rem,1.1vw,1.35rem)] font-semibold leading-tight tracking-tight">{{ item.name }}</h3>
                  <p class="label-mono mt-1 text-ink/55">{{ item.type }}</p>
                </div>
              </div>
              <p class="mt-4 text-[clamp(0.82rem,0.85vw,1rem)] leading-relaxed text-ink/70">{{ item.blurb }}</p>
              <div class="mt-auto pt-4">
                <div class="border-t border-ink/10 pt-3">
                  <p class="label-mono text-ink/50">{{ data.cardLabels.focus }}</p>
                  <p class="mt-1 font-hand text-[clamp(1.05rem,1.15vw,1.4rem)] leading-tight">{{ item.focus }}</p>
                </div>
                <div class="mt-3 flex items-center justify-between gap-2">
                  <div class="flex flex-wrap gap-1">
                    <span v-for="s in item.stages" :key="s" class="rounded-full border border-ink/20 px-2 py-0.5 text-[11px] font-medium">{{ stageLabel[s] ?? s }}</span>
                  </div>
                  <a v-if="item.readMoreHref && item.readMoreHref !== '#'" :href="item.readMoreHref"
                    :target="external(item.readMoreHref) ? '_blank' : undefined" rel="noopener"
                    class="shrink-0 text-sm font-medium text-deep underline-offset-4 hover:underline">{{ data.cardLabels.readMore }}</a>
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
