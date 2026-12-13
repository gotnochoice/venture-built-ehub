<script setup lang="ts">
/** Shared frame for the application pages: hero, a "before you apply" note, then the step form. */
defineProps<{ eyebrow: string; title: string; sub: string; note?: { heading: string; body: readonly string[] }; extra?: string }>()
</script>

<template>
  <div>
    <PageHero :eyebrow="eyebrow" :title="title" :sub="sub">
      <p v-if="extra" class="font-hand text-[clamp(1.3rem,1.5vw,1.9rem)] text-deep">{{ extra }}</p>
    </PageHero>
    <section class="bg-grid px-5 pb-[14vh] md:px-[8.7%]">
      <div class="md:px-[2vw]">
        <aside v-if="note" class="mb-10 grid gap-4 rounded-[clamp(16px,1.4vw,24px)] bg-sand p-6 md:grid-cols-[26%_1fr] md:gap-[3vw] md:p-[2.4vw]">
          <p class="font-hand text-[clamp(1.6rem,1.9vw,2.4rem)] leading-none">{{ note.heading }}</p>
          <div class="grid gap-3 text-[clamp(0.95rem,1vw,1.2rem)] font-medium leading-snug">
            <p v-for="p in note.body" :key="p">{{ p }}</p>
          </div>
        </aside>
        <slot />
      </div>
    </section>
  </div>
</template>
