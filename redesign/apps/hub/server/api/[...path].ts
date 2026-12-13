import { joinURL } from 'ufo'

// Same-origin proxy to the eHub API, so the browser never needs CORS and the API address is set once, at runtime.
export default defineEventHandler((event) => {
  const base = useRuntimeConfig(event).ehubApi as string
  return proxyRequest(event, joinURL(base, event.path.replace(/^\/api/, '')))
})
