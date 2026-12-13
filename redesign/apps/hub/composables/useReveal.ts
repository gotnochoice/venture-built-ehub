// Stagger children marked [data-r] into view when a page mounts or a list changes.
export function useReveal(root: Ref<HTMLElement | undefined>, deps?: WatchSource) {
  const run = async () => {
    await nextTick()
    const { gsap } = await import('gsap')
    const els = root.value?.querySelectorAll('[data-r]:not([data-rd])')
    if (!els?.length) return
    els.forEach(e => e.setAttribute('data-rd', ''))
    gsap.from(els, { opacity: 0, y: 22, duration: .7, ease: 'expo.out', stagger: { each: .04, from: 'start' }, clearProps: 'transform,opacity' })
  }
  onMounted(run)
  if (deps) watch(deps, run)
}
