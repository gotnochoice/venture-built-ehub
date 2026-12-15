import { joinURL } from 'ufo'

// The classic admin page, served by the eHub API at /admin/, proxied here so admin sections not yet in the new
// design stay one click away on the same origin (its API calls go to /api, which this app already proxies).
export default defineEventHandler(async (event) => {
  const base = (useRuntimeConfig(event).ehubApi as string).replace(/\/api\/?$/, '')
  const rest = event.path.replace(/^\/admin-classic\/?/, '').split('?')[0]
  if (rest && rest !== 'index.html') return proxyRequest(event, joinURL(base, '/admin/', rest))
  // The page loads its scripts from /admin/..., which here is the new admin: point them back at this proxy.
  const html = await $fetch<string>(joinURL(base, '/admin/'), { responseType: 'text' })
  setHeader(event, 'content-type', 'text/html; charset=utf-8')
  return html.replaceAll('src="/admin/', 'src="/admin-classic/')
})
