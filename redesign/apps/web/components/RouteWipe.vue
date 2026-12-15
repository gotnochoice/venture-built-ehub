<script setup lang="ts">
import { gsap } from 'gsap'

/** Between pages a brand panel rises over the screen, the logo pops, then it lifts away from the new page. */
const panel = ref<HTMLElement | null>(null)
const router = useRouter()
const nuxtApp = useNuxtApp()
let covering: Promise<void> | null = null

onMounted(() => {
  const el = panel.value!
  const off = router.beforeEach((to, from) => {
    if (to.path === from.path || prefersReducedMotion()) return
    covering = new Promise<void>((resolve) => {
      gsap.timeline({ onComplete: resolve })
        .set(el, { display: 'grid', clipPath: 'inset(100% 0% 0% 0%)' })
        .to(el, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.55, ease: 'expo.inOut' })
        .fromTo(el.querySelector('.rw-mark'), { scale: 0, rotate: -90 }, { scale: 1, rotate: 0, duration: 0.4, ease: 'back.out(2)' }, 0.3)
    })
    return covering
  })
  const unhook = nuxtApp.hook('page:finish', async () => {
    if (!covering) return
    await covering
    covering = null
    gsap.timeline()
      .to(el.querySelector('.rw-mark'), { scale: 0, duration: 0.3, ease: 'power2.in' }, 0.1)
      .to(el, { clipPath: 'inset(0% 0% 100% 0%)', duration: 0.7, ease: 'expo.inOut' }, 0.2)
      .set(el, { display: 'none' })
  })
  onBeforeUnmount(() => { off(); unhook() })
})
</script>

<template>
  <div ref="panel" class="fixed inset-0 z-[90] hidden place-items-center bg-brand" aria-hidden="true">
    <div class="rw-mark grid size-[clamp(64px,6vw,110px)] place-items-center rounded-full bg-ink">
      <VbMark class="w-1/2 brightness-0 invert" />
    </div>
  </div>
</template>
