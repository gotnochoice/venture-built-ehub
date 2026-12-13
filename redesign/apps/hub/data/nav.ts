export interface NavItem { to: string; label: string; icon: string; badge?: number; roles?: Role[] | 'cohort' | 'nonClub' }
export interface NavGroup { id: string; label: string; icon: string; tone: Tone; items: NavItem[] }
export type Tone = 'ink' | 'brand' | 'sand' | 'sky' | 'coral'
export type Role = 'super_admin' | 'chapter_admin' | 'cohort_member' | 'club_member' | 'community_member' | 'investor' | 'mentor' | 'employer' | 'cofounder' | string

// Who gets the full student Hub, and the roles that get a Hub of their own.
export const COHORT_TIER = ['cohort_member', 'club_member', 'chapter_admin', 'super_admin']
export const isPartner = (r?: string) => r === 'mentor' || r === 'investor'

export const home: NavItem = { to: '/', label: 'Dashboard', icon: 'home' }

// The student Hub. `roles: 'cohort'` = Cohort and Club members and admins; an array lists the roles exactly.
export const navGroups: NavGroup[] = [
  { id: 'learning', label: 'Learning', icon: 'book', tone: 'brand', items: [
    { to: '/curriculum', label: 'Curriculum', icon: 'book', roles: 'cohort' },
    { to: '/class', label: 'Club class', icon: 'play', roles: ['club_member'] },
    { to: '/learn', label: 'Learn', icon: 'star' },
    { to: '/progress', label: 'My progress', icon: 'chart', roles: 'cohort' },
    { to: '/journey', label: 'My journey', icon: 'route' },
  ] },
  { id: 'activities', label: 'Activities', icon: 'calendar', tone: 'sand', items: [
    { to: '/events', label: 'Events & sessions', icon: 'calendar' },
    { to: '/attendance', label: 'Attendance', icon: 'check', roles: 'cohort' },
    { to: '/announcements', label: 'Announcements', icon: 'megaphone' },
  ] },
  { id: 'discover', label: 'Discover', icon: 'search', tone: 'sky', items: [
    { to: '/resources', label: 'Resources', icon: 'library', roles: 'nonClub' },
    { to: '/problems', label: 'Problems to solve', icon: 'target' },
    { to: '/investors', label: 'Investor network', icon: 'briefcase' },
    { to: '/opportunities', label: 'Opportunities', icon: 'spark' },
    { to: '/tools', label: 'Build tools', icon: 'wrench' },
  ] },
  { id: 'community', label: 'Community', icon: 'users', tone: 'coral', items: [
    { to: '/directory', label: 'Member directory', icon: 'users' },
    { to: '/cofounders', label: 'Find a co-founder', icon: 'handshake', roles: 'cohort' },
    { to: '/community', label: 'Community', icon: 'chat' },
    { to: '/messages', label: 'Messages', icon: 'mail' },
    { to: '/leaderboard', label: 'Leaderboard', icon: 'trophy', roles: 'cohort' },
  ] },
]

// Mentors and investors, employers and invited co-founders each get a short Hub of their own, like the current Hub.
const PARTNER: NavGroup[] = [
  { id: 'mentor', label: 'Mentoring', icon: 'handshake', tone: 'brand', items: [{ to: '/mentor', label: 'Mentor home', icon: 'handshake' }] },
  { id: 'view', label: 'Student Hub (view only)', icon: 'search', tone: 'sky', items: [
    { to: '/learn', label: 'Learn', icon: 'star' }, { to: '/events', label: 'Events & sessions', icon: 'calendar' }, { to: '/opportunities', label: 'Opportunities', icon: 'spark' },
    { to: '/problems', label: 'Problems to solve', icon: 'target' }, { to: '/leaderboard', label: 'Leaderboard', icon: 'trophy' }, { to: '/announcements', label: 'Announcements', icon: 'megaphone' },
  ] },
]
const EMPLOYER: NavGroup[] = [{ id: 'jobs', label: 'Hiring', icon: 'briefcase', tone: 'brand', items: [{ to: '/jobs', label: 'My job posts', icon: 'briefcase' }] }]
const COFOUNDER: NavGroup[] = [{ id: 'team', label: 'Your team', icon: 'users', tone: 'brand', items: [
  { to: '/team', label: 'My team', icon: 'users' }, { to: '/messages', label: 'Messages', icon: 'mail' }, { to: '/tools', label: 'Build tools', icon: 'wrench' },
  { to: '/opportunities', label: 'Opportunities', icon: 'spark' }, { to: '/announcements', label: 'Announcements', icon: 'megaphone' },
] }]

const allowed = (i: NavItem, role: string) => !i.roles || (i.roles === 'cohort' ? COHORT_TIER.includes(role) : i.roles === 'nonClub' ? COHORT_TIER.includes(role) && role !== 'club_member' : i.roles.includes(role))

/** The sidebar for a role. */
export function navFor(role = ''): { home: NavItem | null; groups: NavGroup[] } {
  if (role === 'employer') return { home: null, groups: EMPLOYER }
  if (role === 'cofounder') return { home: null, groups: COFOUNDER }
  if (isPartner(role)) return { home: null, groups: PARTNER }
  return { home, groups: navGroups.map(g => ({ ...g, items: g.items.filter(i => allowed(i, role)) })).filter(g => g.items.length) }
}
/** Where a role lands after signing in. */
export const homeFor = (role = '') => role === 'employer' ? '/jobs' : role === 'cofounder' ? '/team' : isPartner(role) ? '/mentor' : '/'
/** Pages anyone signed in may open, whatever their role. */
const ALWAYS = ['/profile', '/members', '/settings', '/login', '/checklist']
export function canOpen(path: string, role = '') {
  if (ALWAYS.some(p => path === p || path.startsWith(p + '/'))) return true
  const { home: h, groups } = navFor(role)
  return [...(h ? [h] : []), ...groups.flatMap(g => g.items)].some(i => match(i.to, path))
}

const match = (to: string, path: string) => to === '/' ? path === '/' : path === to || path.startsWith(to + '/')

/** Section and tone for a route, used by the hero and the route wipe. */
export function sectionFor(path: string) {
  if (path === '/') return { group: null, item: home, tone: 'ink' as Tone, index: 0 }
  let n = 0
  for (const g of [...navGroups, ...PARTNER, ...EMPLOYER, ...COFOUNDER]) for (const i of g.items) { n++; if (match(i.to, path)) return { group: g, item: i, tone: g.tone, index: n } }
  const extra: Record<string, string> = { '/checklist': 'Onboarding checklist', '/profile': 'Your profile', '/members': 'Member profile', '/settings': 'Settings' }
  const k = Object.keys(extra).find(p => path.startsWith(p))
  return { group: null, item: k ? { to: k, label: extra[k], icon: 'users' } : null, tone: 'ink' as Tone, index: 0 }
}
export const isActive = match
