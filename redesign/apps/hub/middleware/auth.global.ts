import { canOpen, homeFor } from '~/data/nav'

// Every Hub page needs a signed-in member; /login is the only open page. Each role only opens the pages in its own sidebar.
export default defineNuxtRouteMiddleware(to => {
  const { token, user } = useAuth()
  if (to.path === '/login') { if (token.value) return navigateTo((to.query.next as string) || homeFor(user.value?.role)); return }
  if (!token.value) return navigateTo({ path: '/login', query: to.path === '/' ? {} : { next: to.fullPath } })
  const role = user.value?.role ?? ''
  if (to.path === '/' && homeFor(role) !== '/') return navigateTo(homeFor(role))
  if (!canOpen(to.path, role)) return navigateTo(homeFor(role))
})
