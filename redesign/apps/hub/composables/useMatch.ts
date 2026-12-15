// Matching: score how well an opportunity or a member fits the signed-in member, from their own profile.
// Words in their skills, interests and what they are building or seeking are compared with the other side's text.
const words = (v: unknown) => String(Array.isArray(v) ? v.join(' ') : v ?? '').toLowerCase().split(/[^a-z0-9+#]+/).filter(w => w.length > 2)
const STOP = new Set(['and', 'the', 'for', 'with', 'you', 'your', 'who', 'are', 'good', 'can', 'get', 'need', 'want', 'have', 'from', 'that', 'this', 'into'])

export function useMatch() {
  const me = useHubData('profile', () => api('profile').then(r => r.data), null as any)
  const mine = computed(() => {
    const p = me.data.value || {}
    return { skills: (p.skills || []).map((s: string) => s.toLowerCase()), interests: (p.interests || []).map((s: string) => s.toLowerCase()), seeking: words(`${p.looking_for ?? ''} ${p.what_building ?? ''}`).filter(w => !STOP.has(w)) }
  })
  /** 0–100 plus the reasons, for anything with free text. */
  function score(text: string, extra: string[] = []) {
    const hay = ` ${String(text).toLowerCase()} ${extra.join(' ').toLowerCase()} `
    const has = (t: string) => hay.includes(t.toLowerCase())
    const skills = mine.value.skills.filter(has), interests = mine.value.interests.filter(has)
    const seek = [...new Set(mine.value.seeking.filter(w => hay.includes(` ${w}`)))].slice(0, 3)
    const s = Math.min(100, skills.length * 30 + interests.length * 20 + seek.length * 10)
    return { score: s, reasons: [...skills, ...interests, ...seek].slice(0, 4) }
  }
  const hasProfile = computed(() => mine.value.skills.length + mine.value.interests.length + mine.value.seeking.length > 0)
  return { me, score, hasProfile }
}
