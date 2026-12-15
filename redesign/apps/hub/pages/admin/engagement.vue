<script setup lang="ts">
// Admin: send the weekly email now, and nudge members of a chapter who have gone quiet.
const toast = useToast()
const { chapterId } = useAdminScope()
const sum = ref<any>(null); const rows = ref<any[]>([]); const status = ref('idle'); const error = ref('')
const days = ref('14'); const picked = ref<string[]>([]); const busy = ref('')

async function load() {
  if (!chapterId.value) { sum.value = null; rows.value = []; status.value = 'ready'; return }
  status.value = 'loading'; picked.value = []
  try {
    const [s, r] = await Promise.all([
      api('engagement', { query: { chapterId: chapterId.value, summary: 1 } }),
      api('engagement', { query: { chapterId: chapterId.value, inactive: days.value } }),
    ])
    sum.value = s.data; rows.value = r.data ?? []; status.value = 'ready'; error.value = ''
  } catch (e: any) { error.value = e.message; status.value = 'error' }
}
watch([chapterId, days], load, { immediate: true })

const tiles = computed(() => !sum.value ? [] : [[sum.value.members, 'Members'], [sum.value.active7, 'Seen in the last 7 days'], [sum.value.answered, 'Answered this week'], [sum.value.digestSent, 'Weekly email sent'], [sum.value.digestWaiting, 'Still to email'], [sum.value.unconfirmed, 'Email not confirmed (skipped)']])
const pickable = computed(() => rows.value.filter(m => !m.nudged).map(m => m.id))
const allPicked = computed({ get: () => !!pickable.value.length && picked.value.length === pickable.value.length, set: v => { picked.value = v ? [...pickable.value] : [] } })
function seen(d?: string) { if (!d) return 'Never'; const n = Math.floor((Date.now() - new Date(d).getTime()) / 86400000); return n <= 0 ? 'Today' : n === 1 ? '1 day ago' : `${n} days ago` }

async function sendDigest() {
  if (!confirm('Send this week\'s email to up to 80 members who have not had it yet?')) return
  busy.value = 'digest'
  try {
    const r = (await api('engagement', { method: 'POST', body: { action: 'send-digest', chapterId: chapterId.value, limit: 80 } })).data
    toast(`Sent ${r.sent}${r.failed ? `, ${r.failed} failed` : ''}. ${r.remaining} still to email${r.remaining ? ' (run it again tomorrow)' : ''}.`)
    load()
  } catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
async function nudge() {
  const ids = picked.value
  if (!ids.length) return toast('Tick at least one member.')
  if (ids.length > 25) return toast('Pick up to 25 at a time.')
  if (!confirm(`Send a nudge email to ${ids.length} member${ids.length === 1 ? '' : 's'}?`)) return
  busy.value = 'nudge'
  try {
    const r = (await api('engagement', { method: 'POST', body: { action: 'nudge', chapterId: chapterId.value, userIds: ids } })).data
    toast(`Sent ${r.sent}${r.skipped ? `, ${r.skipped} already nudged this week` : ''}${r.failed ? `, ${r.failed} failed` : ''}.`)
    load()
  } catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Nudge quiet members" lede="Send the weekly email, and give members who have gone quiet a friendly nudge." />
    <AdminScope :cohort="false" />
    <HubState skeleton="list" :status="status" :error="error" :rows="4" :empty="!chapterId" empty-text="Pick a chapter above first." @retry="load">
      <div class="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <div v-for="[n, l] in tiles" :key="l" class="card p-4"><p class="text-2xl font-semibold">{{ n ?? 0 }}</p><p class="text-xs text-ink/55">{{ l }}</p></div>
      </div>

      <section class="card mt-4 p-5">
        <h2 class="font-semibold">Weekly email</h2>
        <p class="mt-1 text-sm text-ink/55">Goes out by itself every Monday. It never sends twice in a week to the same person, and skips anyone who turned it off or has not confirmed their email.</p>
        <p v-if="sum && !sum.emailReady" class="mt-2 text-sm text-coral">Email is not set up yet, so nothing can be sent.</p>
        <button class="btn btn-sm btn-ink mt-3" :disabled="!!busy || (sum && !sum.emailReady)" @click="sendDigest">Send this week's email now (up to 80)</button>
      </section>

      <section class="mt-4">
        <div class="mb-3 flex flex-wrap items-end gap-3">
          <div><h2 class="font-semibold">Gone quiet</h2><p class="text-sm text-ink/55">Tick people and send a nudge (up to 25 at a time, once a week each).</p></div>
          <label class="fld ml-auto">Not seen for<select v-model="days"><option value="7">7 days</option><option value="14">14 days</option><option value="30">30 days</option></select></label>
          <button class="btn btn-sm btn-brand" :disabled="!!busy || !picked.length" @click="nudge">Nudge {{ picked.length || '' }} ticked</button>
        </div>
        <AdminTable :rows="rows" :search="(m: any) => `${fullName(m)} ${m.email}`" empty="Nobody has gone quiet for that long."
          :columns="[{ key: 'pick', label: '' }, { key: 'name', label: 'Member' }, { key: 'role', label: 'Pathway' }, { key: 'last_seen_at', label: 'Last seen' }, { key: 'nudged', label: 'This week' }]">
          <template #tools><label class="flex items-center gap-2 text-xs"><input v-model="allPicked" type="checkbox"> Tick everyone</label></template>
          <template #cell-pick="{ row }"><input v-model="picked" type="checkbox" :value="row.id" :disabled="row.nudged" :aria-label="`Pick ${row.first_name}`"></template>
          <template #cell-name="{ row }"><p class="font-medium">{{ fullName(row) }}</p><p class="text-xs text-ink/55">{{ row.email }}</p></template>
          <template #cell-role="{ row }">{{ roleLabel(row.role) }}</template>
          <template #cell-last_seen_at="{ row }">{{ seen(row.last_seen_at) }}</template>
          <template #cell-nudged="{ row }"><span v-if="row.nudged" class="chip">Nudged</span></template>
        </AdminTable>
      </section>
    </HubState>
  </div>
</template>
