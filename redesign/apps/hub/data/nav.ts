export interface NavItem { to: string; label: string; icon: string; badge?: number }
export interface NavGroup { id: string; label: string; icon: string; tone: Tone; items: NavItem[] }
export type Tone = 'ink' | 'brand' | 'sand' | 'sky' | 'coral'

// Dashboard is pinned; the rest sit in four drop-down sections: Learning, Activities, Discover, Community.
export const home: NavItem = { to: '/', label: 'Dashboard', icon: 'home' }

export const navGroups: NavGroup[] = [
  { id: 'learning', label: 'Learning', icon: 'book', tone: 'brand', items: [
    { to: '/curriculum', label: 'Curriculum', icon: 'book' },
    { to: '/progress', label: 'My progress', icon: 'chart' },
    { to: '/journey', label: 'My journey', icon: 'route' },
  ] },
  { id: 'activities', label: 'Activities', icon: 'calendar', tone: 'sand', items: [
    { to: '/events', label: 'Events & sessions', icon: 'calendar' },
    { to: '/attendance', label: 'Attendance', icon: 'check' },
    { to: '/announcements', label: 'Announcements', icon: 'megaphone' },
  ] },
  { id: 'discover', label: 'Discover', icon: 'search', tone: 'sky', items: [
    { to: '/resources', label: 'Resources', icon: 'library' },
    { to: '/problems', label: 'Problems to solve', icon: 'target' },
    { to: '/investors', label: 'Investor network', icon: 'briefcase' },
    { to: '/opportunities', label: 'Opportunities', icon: 'spark' },
    { to: '/tools', label: 'Build tools', icon: 'wrench' },
  ] },
  { id: 'community', label: 'Community', icon: 'users', tone: 'coral', items: [
    { to: '/directory', label: 'Member directory', icon: 'users' },
    { to: '/cofounders', label: 'Find a co-founder', icon: 'handshake' },
    { to: '/community', label: 'Community', icon: 'chat' },
    { to: '/messages', label: 'Messages', icon: 'mail' },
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
