import { gsap } from 'gsap'
import type { Ref } from 'vue'

/** Run GSAP code scoped to an element; everything is reverted on unmount. */
export function useMotion(scope: Ref<HTMLElement | null>, setup: (ctx: gsap.Context) => void) {
  let ctx: gsap.Context | undefined
  onMounted(() => {
    if (!scope.value) return
    ctx = gsap.context((self) => setup(self), scope.value)
  })
  onBeforeUnmount(() => ctx?.revert())
}

export const prefersReducedMotion = () =>
  import.meta.client && window.matchMedia('(prefers-reduced-motion: reduce)').matches
