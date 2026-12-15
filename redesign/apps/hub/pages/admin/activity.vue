<script setup lang="ts">
// Admin: what is happening across the hub, newest first. Updates every 30 seconds. Never shows DMs or My Journey text.
const { chapterId } = useAdminScope()
const GROUPS = [['all', 'Everything'], ['people', 'People'], ['learning', 'Learning'], ['community', 'Community'], ['posts', 'Posts by the team'], ['safety', 'Safety']] as const
const ROLE: Record<string, string> = { community_member: 'Community', club_member: 'Club', cohort_member: 'Cohort', chapter_admin: 'Admin', super_admin: 'Super admin' }
const MILESTONE: Record<string, string> = { validated_problem: 'validated a problem', talked_to_users: 'talked to users', first_prototype: 'built a first prototype', first_user: 'got a first user', shipped: 'shipped something', completed_resource: 'learned something', other: 'a milestone' }
const ICON: Record<string, string> = { signup: '+', application: 'A', connection: '↔', learn: 'L', journey: 'J', checkin: '✓', project: 'P', problem_interest: '?', room_post: '#', opportunity: '★', problem_post: '?', announcement: '!', report: '⚑', moderation: '⚖', withdrawal: '↩' }
const WARN = ['report', 'moderation', 'withdrawal']

const group = ref('all'); const auto = ref(true)
const items = ref<any[]>([]); const next = ref<string | null>(null); const more = ref(false)
const status = ref('idle'); const error = ref(''); const stamp = ref(''); const loadingOlder = ref(false)

async function load(older = false) {
  if (!chapterId.value) { items.value = []; status.value = 'ready'; return }
  if (older) loadingOlder.value = true
  try {
    const res = await api('activity', { query: { chapterId: chapterId.value, group: group.value, limit: 60, ...(older && next.value ? { before: next.value } : {}) } })
    items.value = older ? items.value.concat(res.data ?? []) : res.data ?? []
    next.value = res.next ?? null; more.value = !!res.more
    stamp.value = new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' })
    status.value = 'ready'; error.value = ''
  } catch (e: any) { if (!items.value.length) status.value = 'error'; error.value = e.message } finally { loadingOlder.value = false }
}
watch([chapterId, group], () => { status.value = 'loading'; items.value = []; load() }, { immediate: true })

// Refresh the newest page every 30 seconds while the tab is visible, unless the admin has loaded older items.
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => { timer = setInterval(() => { if (auto.value && !document.hidden && items.value.length <= 60) load() }, 30000) })
onBeforeUnmount(() => clearInterval(timer))

// One plain sentence per event. Returns parts so names can be bold without v-html.
function sentence(a: any): { who: string; tier: string; text: string; obj?: string } {
  const who = a.actor?.name ?? 'Someone'
  const tier = a.actor && ROLE[a.actor.role] ? ROLE[a.actor.role] : ''
  const d = a.detail ?? ''; const x = a.extra ?? ''
  switch (a.kind) {
    case 'signup': return { who, tier: '', text: `joined as ${ROLE[d] ?? 'a member'}` }
    case 'application': { const [c, s] = d.split(' · '); return { who, tier, text: `applied to`, obj: `${c ?? ''}${s && s !== 'applied' ? ` (${s})` : ''}` } }
    case 'connection': return { who, tier: '', text: d === 'accepted' ? 'connected with' : 'asked to connect with', obj: x }
    case 'learn': return { who, tier, text: 'completed the module', obj: d }
    case 'journey': return { who, tier, text: `added a My Journey update (${MILESTONE[d] ?? 'a milestone'})` }
    case 'checkin': return { who, tier, text: 'checked in to', obj: d }
    case 'project': return { who, tier, text: 'created the project', obj: d }
    case 'problem_interest': return { who, tier, text: 'is interested in', obj: d }
    case 'room_post': return { who, tier, text: `posted in #${x}:`, obj: d }
    case 'opportunity': return { who, tier: '', text: 'posted an opportunity:', obj: d }
    case 'problem_post': return { who, tier: '', text: 'posted a problem:', obj: d }
    case 'announcement': return { who, tier: '', text: 'posted an announcement:', obj: d }
    case 'report': { const [reason, kind, st] = d.split(' · '); return { who, tier: '', text: `reported`, obj: `${x} (${reason}, ${kind === 'room_message' ? 'Community message' : kind}), ${st}` } }
    case 'moderation': return { who, tier: '', text: `did “${d}” on`, obj: x }
    case 'withdrawal': return { who, tier, text: d === 'self' ? 'left on their own:' : d.startsWith('admin:') ? `was moved out by ${d.slice(6)}:` : 'left', obj: x }
    default: return { who, tier: '', text: a.kind }
  }
}
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Live activity" lede="What's happening across the hub, newest first. Private direct messages and the text of My Journey entries are never shown here." />
    <AdminScope :cohort="false">
      <label class="flex items-center gap-2 text-sm"><input v-model="auto" type="checkbox"> Update automatically</label>
      <span class="text-xs text-ink/50">{{ stamp ? `Updated ${stamp}` : 'Loading…' }}</span>
    </AdminScope>
    <div class="mb-4 flex flex-wrap gap-2">
      <button v-for="[k, l] in GROUPS" :key="k" class="chip" :class="group === k && 'chip-on'" @click="group = k">{{ l }}</button>
    </div>
    <p v-if="error && items.length" class="mb-3 rounded-2xl bg-coral/25 p-3 text-sm">{{ error }}</p>

    <HubState skeleton="list" :status="status" :error="error" :rows="6" :empty="!items.length" empty-text="Nothing here yet." @retry="load()">
      <ul class="card divide-y divide-ink/[.05] p-0">
        <li v-for="(a, i) in items" :key="`${a.kind}-${a.at}-${i}`" class="flex items-start gap-3 px-4 py-3">
          <span class="grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-semibold" :class="WARN.includes(a.kind) ? 'bg-coral/30' : 'bg-mint'">{{ ICON[a.kind] ?? '·' }}</span>
          <p class="min-w-0 flex-1 text-sm">
            <b>{{ sentence(a).who }}</b><span v-if="sentence(a).tier" class="text-xs text-ink/50"> ({{ sentence(a).tier }})</span>
            {{ sentence(a).text }} <b v-if="sentence(a).obj">{{ sentence(a).obj }}</b>
            <NuxtLink v-if="a.kind === 'report'" to="/admin/reports" class="btn btn-sm btn-line ml-2 py-0.5">Open reports</NuxtLink>
            <NuxtLink v-if="a.kind === 'withdrawal'" to="/admin/members" class="btn btn-sm btn-line ml-2 py-0.5">Open members</NuxtLink>
          </p>
          <time class="shrink-0 text-xs text-ink/45" :title="fmtWhen(a.at)">{{ ago(a.at) }}</time>
        </li>
      </ul>
      <button v-if="more" class="btn btn-sm btn-line mt-3" :disabled="loadingOlder" @click="load(true)">{{ loadingOlder ? 'Loading…' : 'Show older' }}</button>
    </HubState>
  </div>
</template>
