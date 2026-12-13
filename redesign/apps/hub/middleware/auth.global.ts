// Front-end gate until real auth exists: everything except /login needs a signed-in member.
export default defineNuxtRouteMiddleware(to => {
  const { s } = useHub()
  if (to.path === '/login') { if (s.value.signedIn) return navigateTo((to.query.next as string) || '/') ; return }
  if (!s.value.signedIn) return navigateTo({ path: '/login', query: to.path === '/' ? {} : { next: to.fullPath } })
})
