<script setup lang="ts">
import { navFor, isActive, isAdmin, sectionFor } from '~/data/nav'

const route = useRoute()
const { user, logout: signOut } = useAuth()
// The sidebar follows the member's role: students, mentors and investors, employers and co-founders each see their own.
const nav = computed(() => navFor(user.value?.role, route.path))
const navGroups = computed(() => nav.value.groups)
const home = computed(() => nav.value.home)
const cohort = useCohort()
const myName = computed(() => user.value ? fullName(user.value) : 'Member')
const learning = useLearning()
const myLine = computed(() => {
  const parts: string[] = []
  if (learning.level.value) parts.push(LEVEL_LABEL[learning.level.value])
  parts.push(cohort.data.value.membership?.cohort_name ?? (user.value ? roleLabel(user.value.role) : ''))
  // Cohort members carry their week in the sidebar, like a badge (audit §2).
  if (cohort.inCohort.value && user.value?.role === 'cohort_member') parts.push(`Week ${pad2(cohort.currentWeek.value)} of ${cohort.totalWeeks.value}`)
  return parts.filter(Boolean).join(' · ')
})

// Live unread counts from the API for the Community and Messages badges.
const badges = useState<Record<string, number>>('hub-badges', () => ({}))
async function loadBadges() {
  try {
    const [rooms, threads] = await Promise.all([api<{ data: { unread: number }[] }>('forum'), api<{ data: { dms: { unread: number }[] } }>('messages', { query: { threads: 1 } })])
    badges.value = { ...badges.value, '/community': rooms.data.reduce((a, r) => a + (r.unread || 0), 0), '/messages': threads.data.dms.reduce((a, d) => a + (d.unread || 0), 0) }
  } catch {}
  if (isAdmin(user.value?.role)) loadAdminBadges()
}
// Admins: things waiting for them, as in the classic admin (open reports, suggested tools, job posts to check).
async function loadAdminBadges() {
  const chapterId = (import.meta.client && localStorage.getItem('vb-admin-chapter')) || user.value?.chapterId
  if (!chapterId) return
  const count = (path: string, query: Record<string, any>, keep = (_: any) => true) =>
    api<any>(path, { query: { chapterId, ...query } }).then(r => r?.setup === false ? 0 : (r?.data ?? []).filter(keep).length).catch(() => 0)
  const [reports, tools, jobs] = await Promise.all([
    count('reports', { status: 'open' }, (r: any) => r.status === 'open'),
    count('tools', { all: 1, status: 'pending' }),
    count('opportunities', { jobs: 1, status: 'pending' }),
  ])
  badges.value = { ...badges.value, '/admin/reports': reports, '/admin/tools': tools, '/admin/jobs': jobs }
}
// Club and Community members (not in a Cohort) get their own shade of the brand green (see .theme-club).
// Set on <html> so pop-ups and toasts, which render outside this layout, match too.
const clubSide = computed(() => ['club_member', 'community_member'].includes(user.value?.role ?? ''))
useHead({ htmlAttrs: { class: computed(() => clubSide.value ? 'theme-club' : '') } })
const siteUrl = useRuntimeConfig().public.siteUrl as string
const collapsed = useState('nav-collapsed', () => false)
const drawer = ref(false)
const menu = ref(false)
const q = ref('')
const search = ref<HTMLInputElement>()
const flyout = ref<string | null>(null)

// One section open at a time: the sidebar shows 5 rows instead of 17.
const open = useState<string | null>('nav-open', () => sectionFor(route.path).group?.id ?? null)
const toggle = (id: string) => { open.value = open.value === id ? null : id }
watch(() => route.path, p => {
  const g = sectionFor(p).group; if (g) open.value = g.id
  drawer.value = false; menu.value = false; flyout.value = null
})

const tone: Record<string, string> = { brand: 'bg-brand', sand: 'bg-sand', sky: 'bg-sky', coral: 'bg-coral', ink: 'bg-white' }
const results = computed(() => {
  const t = q.value.trim().toLowerCase(); if (!t) return []
  return [...(home.value ? [home.value] : []), ...navGroups.value.flatMap(g => g.items)].filter(i => i.label.toLowerCase().includes(t))
})
const badgeOf = (to: string) => badges.value[to] ?? 0
const groupBadge = (g: typeof navGroups.value[number]) => g.items.reduce((a, i) => a + badgeOf(i.to), 0)
const groupActive = (g: typeof navGroups.value[number]) => g.items.some(i => isActive(i.to, route.path))

function onKey(e: KeyboardEvent) {
  const typing = /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)
  if (e.key === 'Escape') { q.value = ''; search.value?.blur(); menu.value = false; flyout.value = null }
}
function logout() { signOut() }
function go() { const r = results.value[0]; if (r) { navigateTo(r.to); q.value = ''; search.value?.blur() } }

// Spotlight: cards light up under the cursor.
function spot(e: PointerEvent) {
  const c = (e.target as HTMLElement).closest?.('.card') as HTMLElement | null
  if (!c) return
  const r = c.getBoundingClientRect()
  c.style.setProperty('--mx', `${e.clientX - r.left}px`); c.style.setProperty('--my', `${e.clientY - r.top}px`)
}

onMounted(async () => {
  addEventListener('keydown', onKey)
  addEventListener('pointermove', spot, { passive: true })
  loadBadges(); badgeTimer = setInterval(loadBadges, 60000)
  const { gsap } = await import('gsap')
  gsap.from('.side-row', { opacity: 0, x: -16, duration: .7, ease: 'expo.out', stagger: .05, delay: .1, clearProps: 'all' })
})
let badgeTimer: ReturnType<typeof setInterval>
onBeforeUnmount(() => { removeEventListener('keydown', onKey); removeEventListener('pointermove', spot); clearInterval(badgeTimer) })
</script>

<template>
  <div class="min-h-dvh bg-paper text-ink" :style="{ '--side': collapsed ? '80px' : '264px' }">
    <!-- Mobile top bar -->
    <div class="sticky top-0 z-40 flex h-14 items-center justify-between bg-ink px-4 text-white lg:hidden">
      <NuxtLink to="/" class="flex items-center gap-2 font-medium"><VbMark class="size-7" /> Venture Built <span class="font-hand text-xl text-brand-300">Hub</span></NuxtLink>
      <button class="grid size-10 place-items-center rounded-full bg-white/10" :aria-expanded="drawer" aria-label="Menu" @click="drawer = !drawer"><HubIcon :name="drawer ? 'close' : 'menu'" /></button>
    </div>
    <div v-if="drawer" class="fixed inset-0 z-40 bg-ink/50 lg:hidden" @click="drawer = false" />

    <aside class="fixed inset-y-0 left-0 z-50 flex flex-col overflow-visible bg-ink text-white transition-[width,transform] duration-500 ease-[cubic-bezier(.22,1,.36,1)]"
      :class="[collapsed ? 'lg:w-[80px]' : 'lg:w-[264px]', drawer ? 'w-[284px] translate-x-0' : 'w-[284px] -translate-x-full lg:translate-x-0']">
      <div class="bg-grid-dark pointer-events-none absolute inset-0 opacity-60" />
      <span class="pointer-events-none absolute inset-y-0 right-0 w-px bg-white/10" />

      <!-- Brand -->
      <div class="side-row relative flex h-[72px] items-center gap-2.5 px-5">
        <NuxtLink to="/" class="flex min-w-0 items-center gap-2.5">
          <VbMark class="size-8 shrink-0" />
          <span v-show="!collapsed" class="truncate text-[15px] font-medium tracking-tight">Venture Built <span class="font-hand text-[1.45rem] text-brand-300">Hub</span></span>
        </NuxtLink>
        <button class="ml-auto hidden size-8 place-items-center rounded-full text-white/50 transition hover:bg-white/10 hover:text-white lg:grid" :class="collapsed && 'absolute -right-4 bg-ink ring-1 ring-white/15'" :aria-label="collapsed ? 'Expand menu' : 'Collapse menu'" @click="collapsed = !collapsed">
          <HubIcon name="collapse" :size="16" class="transition-transform duration-500" :class="collapsed && 'rotate-180'" />
        </button>
      </div>

      <!-- Search: opens the Hub-wide search (also "/" or Ctrl/Cmd+K) -->
      <div v-show="!collapsed" class="side-row mx-4 mb-3">
        <button class="flex h-10 w-full items-center gap-2 rounded-full bg-white/[.07] px-4 text-left text-sm text-white/45 ring-1 ring-white/10 transition hover:bg-white/[.12] hover:text-white" @click="useState('search-open').value = true">
          <HubIcon name="search" :size="15" /><span class="flex-1">Search the Hub</span>
          <kbd class="rounded border border-white/15 px-1.5 font-mono text-[10px] text-white/40">/</kbd>
        </button>
      </div>

      <nav class="relative flex-1 overflow-y-auto px-3 pb-4 [scrollbar-width:none]" :class="collapsed && 'lg:overflow-visible'" aria-label="Hub">
        <!-- Pinned -->
        <div v-if="home" class="side-row"><NuxtLink :to="home.to" class="group mb-2 flex h-12 items-center gap-3 rounded-2xl px-3 transition"
          :class="(route.path === home.to) ? 'bg-white text-ink' : 'text-white/75 hover:bg-white/[.06] hover:text-white'" :title="collapsed ? home.label : undefined">
          <span class="grid size-8 shrink-0 place-items-center rounded-xl transition" :class="(route.path === home.to) ? 'bg-brand' : 'bg-white/10'"><HubIcon :name="home.icon" :size="16" /></span>
          <span v-show="!collapsed" class="text-[14px] font-medium">{{ home.label }}</span>
        </NuxtLink></div>

        <p v-show="!collapsed" class="side-row label-mono mb-1 mt-4 px-3 text-white/35">Sections</p>

        <div v-for="(g, gi) in navGroups" :key="g.id" class="side-row relative" @mouseleave="collapsed && (flyout = null)">
          <button class="group flex h-12 w-full items-center gap-3 rounded-2xl px-3 text-left transition"
            :class="open === g.id && !collapsed ? 'bg-white/[.07] text-white' : groupActive(g) ? 'text-white' : 'text-white/70 hover:bg-white/[.05] hover:text-white'"
            :aria-expanded="collapsed ? flyout === g.id : open === g.id" :title="collapsed ? g.label : undefined"
            @click="collapsed ? (flyout = flyout === g.id ? null : g.id) : toggle(g.id)" @mouseenter="collapsed && (flyout = g.id)">
            <span class="relative grid size-8 shrink-0 place-items-center rounded-xl text-ink transition-transform duration-500 group-hover:rotate-[-6deg]" :class="tone[g.tone]">
              <HubIcon :name="g.icon" :size="16" />
              <span v-if="collapsed && groupBadge(g)" class="absolute -right-1 -top-1 size-2.5 rounded-full bg-coral ring-2 ring-ink" />
            </span>
            <span v-show="!collapsed" class="flex-1 text-[14px] font-medium">{{ g.label }}</span>
            <span v-if="!collapsed && groupBadge(g) && open !== g.id" class="grid min-w-5 place-items-center rounded-full bg-coral px-1.5 text-[10px] font-semibold text-ink">{{ groupBadge(g) }}</span>
            <HubIcon v-show="!collapsed" name="chevron" :size="15" class="text-white/45 transition-transform duration-500 ease-[cubic-bezier(.22,1,.36,1)]" :class="open === g.id && 'rotate-180'" />
          </button>

          <!-- Drop-down (expanded sidebar) -->
          <div v-if="!collapsed" class="grid transition-[grid-template-rows,opacity] duration-500 ease-[cubic-bezier(.22,1,.36,1)]" :class="open === g.id ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'">
            <div class="overflow-hidden">
              <div class="relative ml-[27px] border-l border-white/10 py-1 pl-3">
                <NuxtLink v-for="i in g.items" :key="i.to" :to="i.to" :external="i.to.startsWith('/admin-classic') || i.to.startsWith('http')" :target="i.to.startsWith('http') ? '_blank' : undefined" :tabindex="open === g.id ? 0 : -1"
                  class="relative flex h-9 items-center gap-2 rounded-xl px-3 text-[13.5px] transition"
                  :class="isActive(i.to, route.path) ? 'bg-white/10 font-medium text-white' : 'text-white/55 hover:bg-white/[.05] hover:text-white'">
                  <span class="absolute -left-[16.5px] size-[7px] rounded-[2px] transition" :class="isActive(i.to, route.path) ? [tone[g.tone], 'scale-100'] : 'scale-0 bg-white'" />
                  <span class="flex-1 truncate">{{ i.label }}</span>
                  <span v-if="badgeOf(i.to)" class="grid min-w-5 place-items-center rounded-full bg-coral px-1.5 text-[10px] font-semibold text-ink">{{ badgeOf(i.to) }}</span>
                </NuxtLink>
              </div>
            </div>
          </div>

          <!-- Fly-out (collapsed rail) -->
          <Transition enter-from-class="opacity-0 -translate-x-2" leave-to-class="opacity-0 -translate-x-2" enter-active-class="transition duration-300" leave-active-class="transition duration-150">
            <div v-if="collapsed && flyout === g.id" class="absolute left-full top-0 z-20 hidden w-60 pl-3 lg:block">
              <div class="rounded-2xl bg-white p-1.5 text-ink shadow-2xl">
                <p class="label-mono px-3 pb-1 pt-2 text-ink/45">{{ g.label }}</p>
                <NuxtLink v-for="i in g.items" :key="i.to" :to="i.to" :external="i.to.startsWith('/admin-classic') || i.to.startsWith('http')" :target="i.to.startsWith('http') ? '_blank' : undefined" class="flex h-9 items-center gap-2.5 rounded-xl px-3 text-sm transition" :class="isActive(i.to, route.path) ? 'bg-paper font-medium' : 'hover:bg-paper'">
                  <HubIcon :name="i.icon" :size="15" /><span class="flex-1">{{ i.label }}</span>
                  <span v-if="badgeOf(i.to)" class="grid min-w-5 place-items-center rounded-full bg-coral px-1.5 text-[10px] font-semibold">{{ badgeOf(i.to) }}</span>
                </NuxtLink>
              </div>
            </div>
          </Transition>
        </div>
      </nav>

      <!-- Account -->
      <div class="side-row relative p-3">
        <Transition enter-from-class="opacity-0 translate-y-2" leave-to-class="opacity-0 translate-y-2" enter-active-class="transition duration-300" leave-active-class="transition duration-200">
          <div v-if="menu" class="absolute bottom-[calc(100%+4px)] left-3 z-20 w-[236px] rounded-2xl bg-white p-1.5 text-ink shadow-2xl">
            <a :href="siteUrl" class="flex h-9 items-center gap-2.5 rounded-xl px-3 text-sm hover:bg-paper"><HubIcon name="arrow-up" :size="15" /> Main website</a>
            <NuxtLink to="/profile" class="flex h-9 items-center gap-2.5 rounded-xl px-3 text-sm hover:bg-paper" @click="menu = false"><HubIcon name="users" :size="15" /> Your profile</NuxtLink>
            <NuxtLink to="/settings" class="flex h-9 items-center gap-2.5 rounded-xl px-3 text-sm hover:bg-paper" @click="menu = false"><HubIcon name="bell" :size="15" /> Notifications & privacy</NuxtLink>
            <NuxtLink to="/settings#feedback" class="flex h-9 items-center gap-2.5 rounded-xl px-3 text-sm hover:bg-paper" @click="menu = false"><HubIcon name="chat" :size="15" /> Share feedback</NuxtLink>
            <div class="my-1 h-px bg-ink/10" />
            <button class="flex h-9 w-full items-center gap-2.5 rounded-xl px-3 text-sm text-[#c0492b] hover:bg-paper" @click="logout"><HubIcon name="logout" :size="15" /> Log out</button>
          </div>
        </Transition>
        <button class="flex w-full items-center gap-3 rounded-2xl bg-white/[.06] p-2 text-left ring-1 ring-white/10 transition hover:bg-white/[.1]" :aria-expanded="menu" @click="menu = !menu">
          <HubAvatar :initials="initialsOf(myName)" hue="bg-brand-300" size="sm" />
          <span v-show="!collapsed" class="min-w-0 flex-1">
            <span class="block truncate text-sm font-medium">{{ myName }}</span>
            <span class="block truncate text-[11px] text-white/45">{{ myLine }}</span>
          </span>
          <HubIcon v-show="!collapsed" name="chevron" :size="14" class="rotate-180 text-white/40" />
        </button>
      </div>
    </aside>

    <main class="bg-grid relative min-h-dvh transition-[padding] duration-500 ease-[cubic-bezier(.22,1,.36,1)]" :class="collapsed ? 'lg:pl-[80px]' : 'lg:pl-[264px]'">
      <HubWipe />
      <div class="mx-auto max-w-[1320px] px-4 pb-16 pt-4 md:px-6 lg:px-8 lg:pt-6">
        <slot />
      </div>
    </main>
    <HubToast />
    <HubCelebrate />
    <HubSearch />
    <HubWelcome />
  </div>
</template>
