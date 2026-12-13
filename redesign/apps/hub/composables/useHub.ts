// Member state for the redesign: kept in localStorage until the Hub API is wired in.
interface HubStore {
  rsvp: string[]; watched: string[]; submitted: number[]; interested: string[]; connected: string[]
  journal: { id: string; text: string; milestone: boolean; link?: string; at: string }[]
  posts: { id: string; title: string; what: string; stage: string; roles: string[]; time: string; bring: string; at: string }[]
  chat: { id: string; room: string; from: string; text: string; time: string }[]
  dm: Record<string, { me: boolean; text: string; time: string }[]>
  poll?: string; checkins: string[]
  signedIn: boolean
}

const blank = (): HubStore => ({ rsvp: ['w1', 'w2'], watched: [], submitted: [1], interested: [], connected: [], journal: [
  { id: 'j1', text: 'Signed the founder agreement with my co-builder.', milestone: true, at: 'Nov 29' },
  { id: 'j2', text: 'First five problem interviews done in Moremi hall.', milestone: false, at: 'Dec 1' },
], posts: [], chat: [], dm: {}, checkins: ['w1'], signedIn: false })

export function useHub() {
  const s = useState<HubStore>('hub', blank)
  if (import.meta.client && !(globalThis as any).__hubLoaded) {
    (globalThis as any).__hubLoaded = true
    try { const saved = localStorage.getItem('vb-hub'); if (saved) s.value = { ...blank(), ...JSON.parse(saved) } } catch {}
    watch(s, v => localStorage.setItem('vb-hub', JSON.stringify(v)), { deep: true })
  }
  const toggle = (key: 'rsvp' | 'watched' | 'interested' | 'connected', id: string) => {
    const list = s.value[key]; const i = list.indexOf(id); i < 0 ? list.push(id) : list.splice(i, 1); return i < 0
  }
  return { s, toggle }
}

export function useToast() {
  const msg = useState<{ id: number; text: string } | null>('toast', () => null)
  return (text: string) => { msg.value = { id: Date.now(), text } }
}

export const currentWeek = 2
