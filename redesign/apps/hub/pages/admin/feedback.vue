<script setup lang="ts">
// Admin: what members send from the Share feedback button. Mark each one seen or done.
const toast = useToast()
const { chapterId } = useAdminScope()
const KIND: Record<string, string> = { broken: 'Broken', idea: 'Idea', complaint: 'Complaint', other: 'Other' }
const TABS = [['new', 'New'], ['seen', 'Seen'], ['done', 'Done'], ['all', 'Everything']] as const
const tab = ref<string>('new')
const rows = ref<any[]>([]); const counts = ref<Record<string, number>>({}); const status = ref('idle'); const error = ref(''); const busy = ref('')

async function load() {
  if (!chapterId.value) { rows.value = []; status.value = 'ready'; return }
  status.value = 'loading'
  try {
    const r = await api('feedback', { query: { chapterId: chapterId.value, status: tab.value } })
    rows.value = r.data ?? []; counts.value = Object.fromEntries((r.counts ?? []).map((x: any) => [x.status, x.n])); status.value = 'ready'; error.value = ''
  } catch (e: any) {
    // Same setup hint as the classic admin when the feedback table is missing.
    error.value = e.message + (/not switched on/i.test(e.message) ? ' Run database/migrations/feedback_v1.sql in Supabase.' : ''); status.value = 'error'
  }
}
watch([chapterId, tab], load, { immediate: true })

async function setStatus(f: any, to: string) {
  const note = to === 'done' ? prompt('Add a note about what you did (optional):', '') : ''
  if (note === null) return
  busy.value = f.id
  try {
    await api('feedback', { method: 'POST', body: { action: 'set-status', id: f.id, status: to, note } })
    toast(to === 'done' ? 'Marked done' : to === 'seen' ? 'Marked seen' : 'Moved back to new')
    load()
  } catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Member feedback" lede="What members tell you from the Share feedback button. Mark each one seen or done so you know what is handled." />
    <AdminScope :cohort="false">
      <div class="tabs" role="tablist"><button v-for="[k, l] in TABS" :key="k" role="tab" class="tab" :aria-selected="tab === k" @click="tab = k">{{ l }}<span v-if="k !== 'all' && counts[k]" class="ml-1 text-ink/45">{{ counts[k] }}</span></button></div>
    </AdminScope>
    <HubState skeleton="list" :status="status" :error="error" :rows="3" :empty="!chapterId || !rows.length" :empty-text="!chapterId ? 'Pick a chapter above first.' : 'Nothing here.'" @retry="load">
      <div class="grid gap-3">
        <article v-for="f in rows" :key="f.id" class="card p-5">
          <p class="flex flex-wrap items-center gap-2 text-xs text-ink/55">
            <span class="chip chip-on">{{ KIND[f.kind] ?? f.kind }}</span>
            <span>{{ f.anonymous ? 'Anonymous' : (f.who || 'Member') + (f.whoEmail ? ` (${f.whoEmail})` : '') }}</span>
            <span v-if="f.page">· on {{ f.page }}</span><span>· {{ fmtDate(f.created_at) }}</span><span class="chip">{{ f.status }}</span>
          </p>
          <p class="mt-3 whitespace-pre-wrap break-words">{{ f.body }}</p>
          <p v-if="f.admin_note" class="mt-2 text-sm text-ink/55">Your note: {{ f.admin_note }}</p>
          <div class="mt-3 flex flex-wrap gap-2">
            <button v-if="f.status !== 'seen'" class="btn btn-sm btn-line" :disabled="busy === f.id" @click="setStatus(f, 'seen')">Mark seen</button>
            <button v-if="f.status !== 'done'" class="btn btn-sm btn-ink" :disabled="busy === f.id" @click="setStatus(f, 'done')">Mark done</button>
            <button v-if="f.status !== 'new'" class="btn btn-sm btn-line" :disabled="busy === f.id" @click="setStatus(f, 'new')">Back to new</button>
          </div>
        </article>
      </div>
    </HubState>
  </div>
</template>
