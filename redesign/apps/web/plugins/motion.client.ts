import Lenis from 'lenis'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { SplitText } from 'gsap/SplitText'
import { ScrambleTextPlugin } from 'gsap/ScrambleTextPlugin'
import { MorphSVGPlugin } from 'gsap/MorphSVGPlugin'
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin'
import { Flip } from 'gsap/Flip'

export default defineNuxtPlugin((nuxtApp) => {
  gsap.registerPlugin(ScrollTrigger, SplitText, ScrambleTextPlugin, MorphSVGPlugin, DrawSVGPlugin, Flip)

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const lenis = new Lenis({ lerp: reduced ? 1 : 0.1, autoRaf: false, anchors: { offset: -80 } })

  if (import.meta.dev) (window as any).__lenis = lenis
  lenis.on('scroll', ScrollTrigger.update)
  gsap.ticker.add((time) => lenis.raf(time * 1000))
  gsap.ticker.lagSmoothing(0)

  nuxtApp.hook('page:finish', () => {
    lenis.scrollTo(0, { immediate: true })
    requestAnimationFrame(() => ScrollTrigger.refresh())
  })

  return { provide: { lenis } }
})
