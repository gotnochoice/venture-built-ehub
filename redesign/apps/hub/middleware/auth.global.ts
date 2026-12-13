// Every Hub page needs a signed-in member; /login is the only open page.
export default defineNuxtRouteMiddleware(to => {
  const { token } = useAuth()
  if (to.path === '/login') { if (token.value) return navigateTo((to.query.next as string) || '/'); return }
  if (!token.value) return navigateTo({ path: '/login', query: to.path === '/' ? {} : { next: to.fullPath } })
})
