<script setup lang="ts">
import { gsap } from 'gsap'

// A faint coral grid that lights up around the pointer, as on the reference.
const el = ref<HTMLElement | null>(null)
onMounted(() => {
  if (!window.matchMedia('(pointer: fine)').matches || prefersReducedMotion()) return
  const node = el.value!
  const pos = { x: -500, y: -500 }
  const setX = gsap.quickTo(pos, 'x', { duration: 0.6, ease: 'power3.out', onUpdate: () => node.style.setProperty('--mx', `${pos.x}px`) })
  const setY = gsap.quickTo(pos, 'y', { duration: 0.6, ease: 'power3.out', onUpdate: () => node.style.setProperty('--my', `${pos.y}px`) })
  let idle = 0
  const move = (e: PointerEvent) => {
    setX(e.clientX); setY(e.clientY)
    gsap.to(node, { opacity: 1, duration: 0.3, overwrite: 'auto' })
    clearTimeout(idle)
    idle = window.setTimeout(() => gsap.to(node, { opacity: 0, duration: 1.2 }), 900)
  }
  window.addEventListener('pointermove', move)
  onBeforeUnmount(() => { window.removeEventListener('pointermove', move); clearTimeout(idle) })
})
</script>

<template>
  <div ref="el" class="cursor-grid pointer-events-none fixed inset-0 z-[45] opacity-0" aria-hidden="true" />
</template>

<style scoped>
.cursor-grid {
  --mx: -500px; --my: -500px;
  background-image:
    linear-gradient(to right, rgb(242 135 107 / 0.45) 1px, transparent 1px),
    linear-gradient(to bottom, rgb(242 135 107 / 0.45) 1px, transparent 1px);
  background-size: 14px 14px;
  mask-image: radial-gradient(150px 120px at var(--mx) var(--my), #000 0%, rgb(0 0 0 / 0.5) 45%, transparent 100%);
  mix-blend-mode: multiply;
}
</style>
