<script setup lang="ts">
import { gsap } from 'gsap'
import { sectionFor } from '~/data/nav'

/** Between pages a panel in the destination section's colour sweeps over the content area, naming where you are going. */
const panel = ref<HTMLElement>()
const label = ref(''); const section = ref(''); const bg = ref('bg-ink'); const dark = ref(true)
const router = useRouter(); const nuxtApp = useNuxtApp()
const tones: Record<string, [string, boolean]> = { ink: ['bg-ink', true], brand: ['bg-brand', false], sand: ['bg-sand', false], sky: ['bg-sky', false], coral: ['bg-coral', false] }
let covering: Promise<void> | null = null

onMounted(() => {
  const el = panel.value!
  const off = router.beforeEach((to, from) => {
    // The full wipe is kept for the Dashboard and Community; every other page opens straight away.
    if (to.path === from.path || !['/', '/community'].includes(to.path) || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const s = sectionFor(to.path)
    label.value = s.item?.label ?? 'Hub'; section.value = s.group ? s.group.label : 'Venture Built Hub'
    ;[bg.value, dark.value] = tones[s.tone]
    covering = new Promise<void>(resolve => {
      setTimeout(resolve, 900) // never hold navigation hostage if frames are throttled
      gsap.timeline({ onComplete: resolve })
        .set(el, { display: 'grid', clipPath: 'inset(100% 0% 0% 0% round 0px)' })
        .to(el, { clipPath: 'inset(0% 0% 0% 0% round 0px)', duration: .5, ease: 'expo.inOut' })
        .fromTo(el.querySelectorAll('.wl'), { yPercent: 110 }, { yPercent: 0, duration: .5, ease: 'expo.out', stagger: .05 }, .22)
    })
    return covering
  })
  const unhook = nuxtApp.hook('page:finish', async () => {
    if (!covering) return
    await covering; covering = null
    gsap.timeline()
      .to(el.querySelectorAll('.wl'), { yPercent: -110, duration: .35, ease: 'power3.in', stagger: .03 })
      .to(el, { clipPath: 'inset(0% 0% 100% 0% round 0px)', duration: .65, ease: 'expo.inOut' }, .12)
      .set(el, { display: 'none' })
  })
  onBeforeUnmount(() => { off(); unhook() })
})
</script>

<template>
  <div ref="panel" class="fixed inset-y-0 right-0 z-30 hidden place-items-center" :class="[bg, dark ? 'text-white' : 'text-ink', 'left-0 lg:left-[var(--side,264px)]']" aria-hidden="true">
    <div class="text-center">
      <p class="overflow-hidden"><span class="wl label-mono inline-block opacity-60">{{ section }}</span></p>
      <p class="overflow-hidden pb-2"><span class="wl inline-block text-[clamp(2.6rem,7vw,7rem)] font-medium leading-none tracking-[-0.04em]">{{ label }}</span></p>
    </div>
  </div>
</template>
