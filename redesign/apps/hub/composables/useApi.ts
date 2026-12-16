// Talks to the eHub API through the Hub's own /api proxy. The login token is the same Bearer JWT the live app uses.
export interface HubUser { id: string; email: string; firstName: string; lastName: string; role: string; chapterId: string | null }

const TOKEN = 'vb-token', USER = 'vb-user'

export function useAuth() {
  const token = useState<string | null>('auth-token', () => (import.meta.client ? localStorage.getItem(TOKEN) : null))
  const user = useState<HubUser | null>('auth-user', () => {
    if (!import.meta.client) return null
    try { return JSON.parse(localStorage.getItem(USER) || 'null') } catch { return null }
  })
  function set(t: string | null, u: HubUser | null) {
    token.value = t; user.value = u
    if (t) localStorage.setItem(TOKEN, t); else localStorage.removeItem(TOKEN)
    if (u) localStorage.setItem(USER, JSON.stringify(u)); else localStorage.removeItem(USER)
  }
  async function login(email: string, password: string) {
    const r = await $fetch<{ token: string; user: HubUser }>('/api/auth/login', { method: 'POST', body: { email, password } })
    set(r.token, r.user)
    clearNuxtState(k => k.startsWith('hub-'))
    return r.user
  }
  /** Store a sign-in that another endpoint already made (sign-up, Google). */
  function signIn(t: string, u: HubUser) { set(t, u); clearNuxtState(k => k.startsWith('hub-')); return u }
  function logout() { set(null, null); clearNuxtState(k => k.startsWith('hub-')); return navigateTo('/login') }
  return { token, user, login, signIn, logout }
}

/** Call /api/v1/<path>. Throws an Error carrying the API's own message. */
export async function api<T = any>(path: string, opts: { method?: string; body?: any; query?: Record<string, any> } = {}): Promise<T> {
  const { token, logout } = useAuth()
  try {
    return await $fetch<T>(`/api/v1/${path.replace(/^\//, '')}`, {
      method: (opts.method ?? 'GET') as any, body: opts.body, query: opts.query,
      headers: token.value ? { Authorization: `Bearer ${token.value}` } : {},
    })
  } catch (e: any) {
    const status = e?.response?.status, msg = e?.data?.error
    if (status === 401 && token.value) { logout(); throw new Error('Please sign in again.') }
    // The server locks a member to the checklist until it is done: go there.
    if (status === 403 && e?.data?.onboardingRequired) { useState('hub-cob-gate').value = null; navigateTo('/checklist'); throw new Error('Please finish your onboarding checklist first.') }
    throw new Error(msg || (status ? `Request failed (${status})` : 'Can’t reach the Hub right now. Check your connection.'))
  }
}

/** Load once per session and share between pages: useHubData('tools', () => api('tools')). */
export function useHubData<T>(key: string, load: () => Promise<T>, initial: T) {
  const data = useState<T>(`hub-${key}`, () => initial)
  const status = useState<'idle' | 'loading' | 'ready' | 'error'>(`hub-${key}-status`, () => 'idle')
  const error = useState<string>(`hub-${key}-error`, () => '')
  async function refresh() {
    if (status.value === 'idle') status.value = 'loading'
    try { data.value = await load(); status.value = 'ready'; error.value = '' } catch (e: any) { error.value = e.message; status.value = 'error' }
  }
  if (import.meta.client && status.value === 'idle') refresh()
  return { data, status, error, refresh }
}
