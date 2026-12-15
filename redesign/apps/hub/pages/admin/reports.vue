<script setup lang="ts">
// Admin: profiles, chats, projects and room messages members reported, with moderation actions and the suspended list.
const toast = useToast()
const { chapterId } = useAdminScope()
const REASON: Record<string, string> = { harassment: 'Harassment or bullying', inappropriate: 'Inappropriate photo or content', spam: 'Spam or scam', impersonation: 'Impersonation', safety: 'Safety concern', other: 'Something else' }
const KIND: Record<string, string> = { messages: 'Chat', room_message: 'Community room', project: 'Project', profile: 'Profile' }
const show = ref<'open' | 'all'>('open')
const rows = ref<any[]>([]); const status = ref('idle'); const error = ref(''); const busy = ref('')
const suspended = ref<any[]>([])

async function load() {
  if (!chapterId.value) { rows.value = []; suspended.value = []; status.value = 'ready'; return }
  status.value = 'loading'
  try {
    const [r, s] = await Promise.all([
      api('reports', { query: { chapterId: chapterId.value, status: show.value } }),
      api('reports', { query: { chapterId: chapterId.value, suspended: 1 } }).catch(() => ({ data: [] })),
    ])
    rows.value = r.data ?? []; suspended.value = s.data ?? []; status.value = 'ready'; error.value = ''
  } catch (e: any) { error.value = e.message; status.value = 'error' }
}
watch([chapterId, show], load, { immediate: true })

const target = (r: any) => `${r.target_first ?? ''} ${r.target_last ?? ''}`.trim() || 'this member'
const when = (iso: string) => iso ? fmtWhen(iso) : ''

// One place for every moderation action. Asks for a note or a confirm first, as the old admin did.
async function act(kind: string, r: any) {
  const key = `${kind}:${r.id}`
  let note = ''
  const ask: Record<string, string> = { resolve: 'Optional note: what did you do? (only admins see this)', dismiss: 'Optional note: why are you dismissing this?', suspend: 'Reason for suspending (only admins see this):' }
  const sure: Record<string, string> = {
    'remove-photo': `Remove ${target(r)}'s profile photo?`, 'clear-profile': `Clear ${target(r)}'s bio, project and links?`,
    unsuspend: 'Let this member use the hub again?', suspend: 'Suspend this account? They will be signed out and blocked from the hub until unsuspended.',
    'hide-project': 'Hide this project from everyone except its team?', 'unhide-project': 'Show this project again?', 'remove-message': 'Remove this message for everyone in the room?',
  }
  if (ask[kind]) { const v = prompt(ask[kind]); if (v === null) return; note = v }
  if (sure[kind] && !confirm(sure[kind])) return
  busy.value = key
  try {
    if (kind === 'hide-project' || kind === 'unhide-project') await api('projects', { method: 'POST', body: { action: kind === 'hide-project' ? 'hide' : 'unhide', id: r.evidence.project.id } })
    else if (kind === 'remove-message') await api(`forum/${encodeURIComponent(r.evidence.messageId)}`, { method: 'DELETE' })
    else if (kind === 'resolve' || kind === 'dismiss') await api('reports', { method: 'POST', body: { action: kind, id: r.id, note } })
    else await api('reports', { method: 'POST', body: { action: kind, userId: r.target_id ?? r.id, reportId: r.target_id ? r.id : null, note } })
    toast(kind === 'remove-message' ? 'Message removed. Mark the report resolved when you are done.' : 'Done')
    if (!['hide-project', 'unhide-project', 'remove-message'].includes(kind)) await load()
  } catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Reports" lede="Profiles and chats members have reported. Each report keeps a snapshot of what was reported. Reporters stay anonymous to the person they reported." />
    <AdminScope :cohort="false">
      <div class="tabs" role="tablist">
        <button role="tab" class="tab" :aria-selected="show === 'open'" @click="show = 'open'">Open</button>
        <button role="tab" class="tab" :aria-selected="show === 'all'" @click="show = 'all'">All reports</button>
      </div>
    </AdminScope>

    <HubState skeleton="list" :status="status" :error="error" :rows="3" :empty="!rows.length" :empty-text="show === 'open' ? 'No open reports. Good news.' : 'No reports yet.'" @retry="load">
      <div class="grid gap-3">
        <article v-for="r in rows" :key="r.id" class="card p-5" :class="r.status !== 'open' && 'opacity-70'">
          <div class="flex flex-wrap items-center gap-2">
            <NuxtLink :to="`/members/${r.target_id}`" class="font-semibold hover:underline">{{ target(r) }}</NuxtLink>
            <span class="chip chip-on">{{ REASON[r.reason] ?? r.reason }}</span>
            <span class="chip">{{ KIND[r.kind] ?? 'Profile' }}</span>
            <span v-if="r.target_report_count > 1" class="chip">{{ r.target_report_count }} reports in total</span>
            <span v-if="r.target_suspended_at" class="chip bg-coral/30">Suspended</span>
            <span v-if="r.status !== 'open'" class="chip">{{ r.status }}</span>
          </div>
          <p class="mt-1 text-sm text-ink/55">Reported by {{ r.reporter_first ? `${r.reporter_first} ${r.reporter_last ?? ''}` : 'a former member' }} · {{ when(r.created_at) }}<template v-if="r.admin_note"> · Note: {{ r.admin_note }}</template></p>
          <p v-if="r.details" class="mt-3 text-sm italic">“{{ r.details }}”</p>

          <!-- Snapshot of what was reported -->
          <div v-if="r.evidence?.messages" class="mt-3 grid gap-1.5 rounded-2xl bg-paper/70 p-4 text-sm">
            <p v-if="r.evidence.room" class="text-xs text-ink/55">In #{{ r.evidence.room }}. The reported message is highlighted.</p>
            <p v-if="!r.evidence.messages.length" class="text-ink/55">No messages between them yet.</p>
            <p v-for="(m, i) in r.evidence.messages" :key="i" :class="m.from === 'reported' && 'rounded-lg bg-coral/20 px-2 py-1'">
              <b>{{ m.name || (m.from === 'reported' ? r.target_first : r.reporter_first || 'Reporter') }}:</b> {{ m.body }} <span class="text-xs text-ink/45">{{ when(m.at) }}</span>
            </p>
          </div>
          <div v-else-if="r.evidence?.project" class="mt-3 grid gap-1 rounded-2xl bg-paper/70 p-4 text-sm">
            <img v-if="r.evidence.project.image_url" :src="r.evidence.project.image_url" alt="Reported cover" class="mb-2 h-[90px] w-40 rounded-lg object-cover">
            <p><b>Project:</b> {{ r.evidence.project.name }}</p>
            <p v-if="r.evidence.project.summary"><b>Summary:</b> {{ r.evidence.project.summary }}</p>
            <p v-if="r.evidence.project.problem"><b>Problem:</b> {{ r.evidence.project.problem }}</p>
            <p v-if="(r.evidence.project.links || []).length"><b>Links:</b> {{ r.evidence.project.links.join(', ') }}</p>
          </div>
          <div v-else-if="r.evidence?.profile" class="mt-3 grid gap-1 rounded-2xl bg-paper/70 p-4 text-sm">
            <img v-if="r.evidence.profile.profile_image_url" :src="r.evidence.profile.profile_image_url" alt="Reported photo" class="mb-2 h-24 w-24 rounded-xl object-cover">
            <p v-if="r.evidence.profile.bio"><b>Bio:</b> {{ r.evidence.profile.bio }}</p>
            <p v-if="r.evidence.profile.what_building"><b>Building:</b> {{ r.evidence.profile.what_building }}</p>
            <p v-if="r.evidence.profile.looking_for"><b>Looking for:</b> {{ r.evidence.profile.looking_for }}</p>
            <p v-if="!r.evidence.profile.profile_image_url && !r.evidence.profile.bio && !r.evidence.profile.what_building && !r.evidence.profile.looking_for" class="text-ink/55">Profile was empty when reported.</p>
          </div>

          <div class="mt-4 flex flex-wrap gap-2" :class="busy.endsWith(`:${r.id}`) && 'pointer-events-none opacity-60'">
            <template v-if="r.status === 'open'">
              <button class="btn btn-sm btn-ink" @click="act('resolve', r)">Mark resolved</button>
              <button class="btn btn-sm btn-line" @click="act('dismiss', r)">Dismiss</button>
            </template>
            <template v-if="r.kind === 'project' && r.evidence?.project">
              <button class="btn btn-sm btn-line" @click="act('hide-project', r)">Hide project</button>
              <button class="btn btn-sm btn-line" @click="act('unhide-project', r)">Unhide</button>
            </template>
            <button v-if="r.kind === 'room_message' && r.evidence?.messageId" class="btn btn-sm btn-line" @click="act('remove-message', r)">Remove message</button>
            <template v-if="r.kind === 'profile'">
              <button class="btn btn-sm btn-line" @click="act('remove-photo', r)">Remove photo</button>
              <button class="btn btn-sm btn-line" @click="act('clear-profile', r)">Clear profile text</button>
            </template>
            <button v-if="r.target_suspended_at" class="btn btn-sm btn-line" @click="act('unsuspend', r)">Unsuspend</button>
            <button v-else class="btn btn-sm btn-line text-red-700" @click="act('suspend', r)">Suspend account</button>
          </div>
        </article>
      </div>
    </HubState>

    <section v-if="status === 'ready' && chapterId" class="mt-8">
      <h2 class="mb-1 font-semibold">Suspended members</h2>
      <p class="mb-3 text-sm text-ink/55">Suspended members can't sign in or use the hub, and are hidden from the Directory.</p>
      <AdminTable :rows="suspended" empty="No suspended members." :columns="[{ key: 'name', label: 'Member' }, { key: 'suspended_reason', label: 'Reason' }, { key: 'suspended_at', label: 'Suspended' }, { key: 'act', label: '', class: 'text-right' }]">
        <template #cell-name="{ row }"><p class="font-medium">{{ fullName(row) }}</p><p class="text-xs text-ink/55">{{ row.email }}</p></template>
        <template #cell-suspended_reason="{ row }">{{ row.suspended_reason || '—' }}</template>
        <template #cell-suspended_at="{ row }"><span class="whitespace-nowrap">{{ fmtDate(row.suspended_at) }}</span><p v-if="row.by_first" class="text-xs text-ink/55">by {{ row.by_first }}</p></template>
        <template #cell-act="{ row }"><button class="btn btn-sm btn-line" :disabled="busy === `unsuspend:${row.id}`" @click="act('unsuspend', row)">Unsuspend</button></template>
      </AdminTable>
    </section>
  </div>
</template>
