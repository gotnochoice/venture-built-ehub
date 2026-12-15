import type { Ref } from 'vue'

/** True once the preloader starts revealing the page. Call in setup. */
export const useIntroDone = () => useState('vb-intro-done', () => false)

/** Run `cb` once `done` is true (immediately if it already is). */
export function onIntro(done: Ref<boolean>, cb: () => void) {
  if (done.value) return cb()
  const stop = watch(done, (v) => { if (v) { stop(); cb() } })
}
