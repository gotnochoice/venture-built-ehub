export interface NavItem { to: string; label: string; icon: string; badge?: number }
export interface NavGroup { id: string; label: string; icon: string; tone: Tone; items: NavItem[] }
export type Tone = 'ink' | 'brand' | 'sand' | 'sky' | 'coral'

// Dashboard is pinned; the other 16 destinations of the live Hub sit in four drop-down sections.
export const home: NavItem = { to: '/', label: 'Dashboard', icon: 'home' }

export const navGroups: NavGroup[] = [
  { id: 'build', label: 'Build', icon: 'book', tone: 'brand', items: [
    { to: '/curriculum', label: 'Curriculum', icon: 'book' },
    { to: '/progress', label: 'Progress', icon: 'chart' },
    { to: '/journey', label: 'My journey', icon: 'route' },
  ] },
  { id: 'show-up', label: 'Show up', icon: 'calendar', tone: 'sand', items: [
    { to: '/events', label: 'Events & sessions', icon: 'calendar' },
    { to: '/attendance', label: 'Attendance', icon: 'check' },
    { to: '/announcements', label: 'Announcements', icon: 'megaphone', badge: 2 },
  ] },
  { id: 'find', label: 'Find', icon: 'search', tone: 'sky', items: [
    { to: '/resources', label: 'Resources', icon: 'library' },
    { to: '/problems', label: 'Problems to solve', icon: 'target' },
    { to: '/investors', label: 'Investor network', icon: 'briefcase' },
    { to: '/opportunities', label: 'Opportunities', icon: 'spark' },
    { to: '/tools', label: 'Build tools', icon: 'wrench' },
  ] },
  { id: 'people', label: 'People', icon: 'users', tone: 'coral', items: [
    { to: '/directory', label: 'Member directory', icon: 'users' },
    { to: '/cofounders', label: 'Co-founders', icon: 'handshake' },
    { to: '/community', label: 'Community', icon: 'chat', badge: 3 },
    { to: '/messages', label: 'Messages', icon: 'mail', badge: 1 },
    { to: '/leaderboard', label: 'Leaderboard', icon: 'trophy' },
  ] },
]

const match = (to: string, path: string) => to === '/' ? path === '/' : path === to || path.startsWith(to + '/')

/** Section, tone and running number for a route, used by the hero and the route wipe. */
export function sectionFor(path: string) {
  if (path === '/') return { group: null, item: home, tone: 'ink' as Tone, index: 0 }
  let n = 0
  for (const g of navGroups) for (const i of g.items) { n++; if (match(i.to, path)) return { group: g, item: i, tone: g.tone, index: n } }
  return { group: null, item: null, tone: 'ink' as Tone, index: 0 }
}
export const isActive = match
