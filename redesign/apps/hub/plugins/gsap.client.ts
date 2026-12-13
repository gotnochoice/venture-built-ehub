import { gsap } from 'gsap'
import { Flip } from 'gsap/Flip'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { SplitText } from 'gsap/SplitText'
import { ScrambleTextPlugin } from 'gsap/ScrambleTextPlugin'

export default defineNuxtPlugin(() => {
  gsap.registerPlugin(Flip, ScrollTrigger, SplitText, ScrambleTextPlugin)
})
