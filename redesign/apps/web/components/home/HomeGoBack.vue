<script setup lang="ts">
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

// Folder tabs that keep sliding up beside the card, like files being filed away.
const colors = ['bg-steel', 'bg-lime', 'bg-sage', 'bg-sky', 'bg-lime', 'bg-sand', 'bg-sky', 'bg-brand-300', 'bg-sage', 'bg-sand']
const labels = ['Your idea', 'Problem', 'Prototype', 'Users', 'Pitch', 'Team', 'Demo Day', 'Feedback', 'MVP', 'Launch']
const tabPos = ['right-[6%]', 'left-[38%]', 'left-[6%]']
const folders = [...colors, ...colors].map((c, i) => ({ c, l: labels[i % labels.length], p: tabPos[i % 3] }))

const root = ref<HTMLElement | null>(null)
useMotion(root, () => {
  gsap.from('.gb-card', {
    y: 60, opacity: 0, duration: 1, ease: 'power3.out',
    scrollTrigger: { trigger: root.value, start: 'top 70%' },
  })
  if (prefersReducedMotion()) return
  const loop = gsap.to('.gb-track', { yPercent: -50, duration: 26, ease: 'none', repeat: -1 })
  // scrolling nudges the stack along a little faster
  ScrollTrigger.create({
    trigger: root.value, start: 'top bottom', end: 'bottom top',
    onUpdate: s => gsap.to(loop, { timeScale: 1 + Math.min(4, Math.abs(s.getVelocity()) / 400), duration: 0.2, overwrite: true, onComplete: () => { gsap.to(loop, { timeScale: 1, duration: 0.8 }) } }),
  })
})
</script>

<template>
  <section ref="root" class="bg-grid relative px-[1.6vw] py-[10vh]">
    <div class="grid gap-3 md:h-[86vh] md:grid-cols-[1fr_36%]">
      <div class="gb-card flex flex-col rounded-[clamp(16px,1.4vw,24px)] bg-white p-6 md:p-[1.6vw]">
        <h2 class="max-w-[14ch] text-[clamp(1.8rem,2.3vw,3rem)] font-medium leading-[1.05]">Go back to building the thing</h2>
        <p class="mt-3 max-w-[30ch] text-[clamp(0.95rem,1vw,1.2rem)] font-medium leading-snug">Venture Built handles the rest. Join once, and stop starting from scratch for every new idea.</p>
        <CtaLink to="/join-us" variant="ink" class="mt-10 md:mt-auto">Join Venture Built</CtaLink>
      </div>

      <div class="relative h-[60vh] overflow-hidden rounded-[clamp(16px,1.4vw,24px)] md:h-auto">
        <div class="gb-track">
          <div v-for="(f, i) in folders" :key="i" class="relative -mt-[2.2vh] h-[11vh] first:mt-0" :class="f.c">
            <span class="folder-tab absolute -top-[3.4vh] h-[3.6vh] w-[34%]" :class="[f.c, f.p]">
              <span class="absolute inset-0 grid place-items-center font-hand text-[clamp(1rem,1.15vw,1.5rem)] text-ink">{{ f.l }}</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.folder-tab { clip-path: polygon(10% 0, 90% 0, 100% 100%, 0 100%); border-radius: 10px 10px 0 0; }
</style>
