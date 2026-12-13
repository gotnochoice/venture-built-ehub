// Stagger children marked [data-r] into view when a page mounts or a list changes.
export function useReveal(root: Ref<HTMLElement | undefined>, deps?: WatchSource) {
  const run = async () => {
    await nextTick()
    const { gsap } = await import('gsap')
    const els = root.value?.querySelectorAll('[data-r]:not([data-rd])')
    if (!els?.length) return
    els.forEach(e => e.setAttribute('data-rd', ''))
    // Quick and capped, so long lists never hold the page back.
    gsap.from(els, { opacity: 0, y: 12, duration: .4, ease: 'power3.out', stagger: { amount: Math.min(.25, els.length * .03) }, clearProps: 'transform,opacity' })
  }
  onMounted(run)
  if (deps) watch(deps, run)
}
