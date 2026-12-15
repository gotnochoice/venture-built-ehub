import { canOpen, homeFor } from '~/data/nav'

// Every Hub page needs a signed-in member; /login is the only open page. Each role only opens the pages in its own sidebar.
export default defineNuxtRouteMiddleware(async to => {
  const { token, user } = useAuth()
  if (to.path === '/login') { if (token.value) return navigateTo((to.query.next as string) || homeFor(user.value?.role)); return }
  if (!token.value) return navigateTo({ path: '/login', query: to.fullPath === '/' ? {} : { next: to.fullPath } })
  const role = user.value?.role ?? ''
  // Cohort members whose cohort turns the checklist on can only reach the checklist until it is done (like the current Hub).
  if (['cohort_member', 'club_member'].includes(role)) {
    const g = await useChecklist().check()
    if (g?.required && !['/checklist', '/settings'].includes(to.path)) return navigateTo('/checklist')
  }
  if (to.path === '/checklist') return
  if (to.path === '/' && homeFor(role) !== '/') return navigateTo(homeFor(role))
  if (!canOpen(to.path, role)) return navigateTo(homeFor(role))
})
