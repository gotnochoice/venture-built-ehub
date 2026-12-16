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

// Admin: chapter admins and super admins. Same groups and order as the current admin, at /admin/<view>.
export const ADMIN_ROLES = ['super_admin', 'chapter_admin']
export const isAdmin = (r?: string) => ADMIN_ROLES.includes(r ?? '')
export const adminHome: NavItem = { to: '/admin', label: 'Admin home', icon: 'home' }
export const ADMIN: NavGroup[] = [
  { id: 'a-home', label: 'Overview', icon: 'chart', tone: 'ink', items: [
    { to: '/admin/reports', label: 'Reports', icon: 'flag' }, { to: '/admin/analytics', label: 'Numbers', icon: 'chart' }, { to: '/admin/activity', label: 'Live activity', icon: 'spark' },
  ] },
  { id: 'a-run', label: 'Run the cohort', icon: 'book', tone: 'brand', items: [
    { to: '/admin/onboarding', label: 'Onboarding checklist', icon: 'check' }, { to: '/admin/weeks', label: 'Weekly plan & sessions', icon: 'calendar' },
    { to: '/admin/attendance', label: 'Attendance', icon: 'qr' }, { to: '/admin/gradebook', label: 'Class progress', icon: 'chart' },
    { to: '/admin/mnotes', label: 'Member notes', icon: 'doc' }, { to: '/admin/review', label: 'Check student work', icon: 'star' },
    { to: '/admin/volunteers', label: 'Volunteers', icon: 'handshake' }, { to: '/admin/scores', label: 'Leaderboard & scores', icon: 'trophy' },
    { to: '/admin/resources', label: 'Learn materials', icon: 'library' }, { to: '/admin/tools', label: 'Build tools', icon: 'wrench' },
  ] },
  { id: 'a-people', label: 'People', icon: 'users', tone: 'sky', items: [
    { to: '/admin/applications', label: 'Applications', icon: 'mail' }, { to: '/admin/admit', label: 'Add a student', icon: 'plus' },
    { to: '/admin/members', label: 'All members', icon: 'users' }, { to: '/admin/emaillist', label: 'Email list', icon: 'send' },
    { to: '/admin/cohorts', label: 'Cohorts', icon: 'route' }, { to: '/admin/chapters', label: 'Chapters', icon: 'pin' },
    { to: '/admin/investors', label: 'Mentors & investors', icon: 'briefcase' }, { to: '/admin/cofounders', label: 'Co-founders', icon: 'handshake' },
    { to: '/admin/jobs', label: 'Job posts', icon: 'briefcase' },
  ] },
  { id: 'a-talk', label: 'Talk to members', icon: 'megaphone', tone: 'sand', items: [
    { to: '/admin/announcements', label: 'Announcements', icon: 'megaphone' }, { to: '/admin/engagement', label: 'Nudge quiet members', icon: 'bell' },
    { to: '/admin/feedback', label: 'Member feedback', icon: 'chat' },
  ] },
  { id: 'a-content', label: 'Community content', icon: 'chat', tone: 'coral', items: [
    { to: '/admin/rooms', label: 'Community rooms', icon: 'chat' }, { to: '/admin/problems', label: 'Problems to solve', icon: 'target' },
    { to: '/admin/opportunities', label: 'Opportunities', icon: 'spark' }, { to: '/admin/pods', label: 'Pods', icon: 'users' },
    { to: '/admin/spotlights', label: 'Spotlights', icon: 'star' },
  ] },
  { id: 'a-back', label: 'Member view', icon: 'arrow', tone: 'ink', items: [{ to: '/', label: 'Back to the Hub', icon: 'arrow' }, { to: '/admin-classic/', label: 'Classic admin', icon: 'lock' }] },
]
const OPEN_ADMIN: NavGroup = { id: 'admin', label: 'Admin', icon: 'lock', tone: 'ink', items: [{ to: '/admin', label: 'Open admin', icon: 'lock' }] }

const allowed = (i: NavItem, role: string) => !i.roles || (i.roles === 'cohort' ? COHORT_TIER.includes(role) : i.roles === 'nonClub' ? COHORT_TIER.includes(role) && role !== 'club_member' : i.roles.includes(role))

/** The sidebar for a role. */
export function navFor(role = '', path = ''): { home: NavItem | null; groups: NavGroup[] } {
  if (isAdmin(role) && (path === '/admin' || path.startsWith('/admin/'))) return { home: adminHome, groups: ADMIN }
  if (role === 'employer') return { home: null, groups: EMPLOYER }
  if (role === 'cofounder') return { home: null, groups: COFOUNDER }
  if (isPartner(role)) return { home: null, groups: PARTNER }
  // For Club members, Learn is the optional library next to the Club class, so it is called Learn more.
  const label = (i: NavItem) => role === 'club_member' && i.to === '/learn' ? { ...i, label: 'Learn more' } : i
  const groups = navGroups.map(g => ({ ...g, items: g.items.filter(i => allowed(i, role)).map(label) })).filter(g => g.items.length)
  return { home, groups: isAdmin(role) ? [...groups, OPEN_ADMIN] : groups }
}
/** Where a role lands after signing in. */
export const homeFor = (role = '') => role === 'employer' ? '/jobs' : role === 'cofounder' ? '/team' : isPartner(role) ? '/mentor' : '/'
/** Pages anyone signed in may open, whatever their role. */
const ALWAYS = ['/profile', '/members', '/settings', '/login', '/checklist', '/checkin']
export function canOpen(path: string, role = '') {
  if (path === '/admin' || path.startsWith('/admin/')) return isAdmin(role)
  if (ALWAYS.some(p => path === p || path.startsWith(p + '/'))) return true
  const { home: h, groups } = navFor(role)
  return [...(h ? [h] : []), ...groups.flatMap(g => g.items)].some(i => match(i.to, path))
}

const match = (to: string, path: string) => to === '/' ? path === '/' : path === to || path.startsWith(to + '/')

/** Section and tone for a route, used by the hero and the route wipe. */
export function sectionFor(path: string) {
  if (path === '/') return { group: null, item: home, tone: 'ink' as Tone, index: 0 }
  if (path === '/admin') return { group: null, item: adminHome, tone: 'ink' as Tone, index: 0 }
  let n = 0
  for (const g of [...ADMIN.slice(0, -1), ...navGroups, ...PARTNER, ...EMPLOYER, ...COFOUNDER]) for (const i of g.items) { n++; if (match(i.to, path)) return { group: g, item: i, tone: g.tone, index: n } }
  const extra: Record<string, string> = { '/checklist': 'Onboarding checklist', '/profile': 'Your profile', '/members': 'Member profile', '/settings': 'Settings' }
  const k = Object.keys(extra).find(p => path.startsWith(p))
  return { group: null, item: k ? { to: k, label: extra[k], icon: 'users' } : null, tone: 'ink' as Tone, index: 0 }
}
export const isActive = match
