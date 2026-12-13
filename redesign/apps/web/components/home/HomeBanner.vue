<script setup lang="ts">
import { gsap } from 'gsap'

const root = ref<HTMLElement | null>(null)
useMotion(root, () => {
  if (prefersReducedMotion()) return
  // the banner starts as an inset card and stretches to the screen edges as it reaches the middle
  gsap.fromTo('.bn-card', { clipPath: 'inset(0% 7% 0% 7% round 28px 28px 28px 28px)' }, {
    clipPath: 'inset(0% 0% 0% 0% round 0px 0px 0px 0px)', ease: 'none',
    scrollTrigger: { trigger: root.value, start: 'top bottom', end: 'center center', scrub: true },
  })
  gsap.from('.bn-copy > *', { y: 30, opacity: 0, duration: 0.8, ease: 'power3.out', stagger: 0.08, scrollTrigger: { trigger: root.value, start: 'top 70%' } })
})
</script>

<template>
  <section ref="root" class="relative bg-paper py-[6vh]">
    <div class="bn-card bg-lime">
      <div class="bn-copy grid items-center gap-6 px-6 py-[9vh] md:grid-cols-[1fr_1fr] md:px-[8.7%]">
        <h2 class="max-w-[16ch] text-[clamp(1.9rem,2.6vw,3.4rem)] font-medium leading-[1.04]">Start where you are. Bring what you have.</h2>
        <div>
          <p class="max-w-[42ch] text-[clamp(0.95rem,1vw,1.2rem)] font-medium leading-snug">An idea, a problem you can't stop noticing, or just curiosity. The Community is open all year, from anywhere in Africa.</p>
          <CtaLink to="/join-us#community" variant="ink" class="cta--sm mt-5">Join the Community</CtaLink>
        </div>
      </div>
    </div>
  </section>
</template>
