import { canOpen, homeFor } from '~/data/nav'

// Every Hub page needs a signed-in member. Each role only opens the pages in its own sidebar.
// The pages that need no sign-in: log in, create an account, forgot and reset password, confirm email.
const OPEN = ['/login', '/join', '/forgot', '/reset', '/verify', '/privacy', '/terms']
export default defineNuxtRouteMiddleware(async to => {
  const { token, user } = useAuth()
  const q = to.query
  // Links in emails and on the projector QR code open the Hub's front door with a question mark: send each to its own page.
  if (to.path === '/') {
    if (typeof q.verify === 'string') return navigateTo({ path: '/verify', query: { token: q.verify } })
    if (typeof q.reset === 'string') return navigateTo({ path: '/reset', query: { token: q.reset } })
    if (typeof q.cofounder === 'string') return navigateTo({ path: '/join', query: { cofounder: q.cofounder } })
    if (typeof q.checkin === 'string') return navigateTo({ path: '/checkin', query: { s: q.checkin, ...(typeof q.k === 'string' ? { k: q.k } : {}) } })
  }
  // A friend's invite link (?ref=): remember who invited this person until they sign up.
  if (import.meta.client && typeof q.ref === 'string' && /^[0-9a-f]{12}$/i.test(q.ref)) { try { localStorage.setItem('vb_ref', q.ref.toLowerCase()) } catch { /* private mode */ } }
  if (to.path.startsWith('/certificate/')) return   // a shared Club certificate: open to anyone
  if (OPEN.includes(to.path)) {
    if (token.value && ['/login', '/join', '/forgot'].includes(to.path)) return navigateTo((to.query.next as string) || homeFor(user.value?.role))
    return
  }
  if (!token.value) return navigateTo({ path: '/login', query: to.fullPath === '/' ? {} : { next: to.fullPath } })
  const role = user.value?.role ?? ''
  // Cohort members whose cohort turns the checklist on can only reach the checklist until it is done (like the current Hub).
  if (['cohort_member', 'club_member'].includes(role)) {
    const g = await useChecklist().check()
    if (g?.required && !['/checklist', '/settings', '/checkin', '/buddy', '/learn'].includes(to.path)) return navigateTo('/checklist')
  }
  if (to.path === '/checklist') return
  if (to.path === '/' && homeFor(role) !== '/') return navigateTo(homeFor(role))
  if (!canOpen(to.path, role)) return navigateTo(homeFor(role))
})
