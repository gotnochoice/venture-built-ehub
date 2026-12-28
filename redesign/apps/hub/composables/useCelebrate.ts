// A celebration that pops up on screen (new badge, level confirmed, certificate earned). Shown by components/HubCelebrate.vue.
export interface Celebration { icon: string; title: string; text?: string; to?: string; cta?: string }
export function useCelebrate() {
  const queue = useState<Celebration[]>('celebrate-queue', () => [])
  const show = (c: Celebration) => { queue.value = [...queue.value, c] }
  const next = () => { queue.value = queue.value.slice(1) }
  return { queue, show, next }
}
