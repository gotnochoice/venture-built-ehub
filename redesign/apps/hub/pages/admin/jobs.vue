<script setup lang="ts">
// Admin: jobs, internships, volunteer roles and gigs posted by employers. Approve, send back, or take down each one before students see it.
const toast = useToast()
const { chapterId } = useAdminScope()
const TABS = [['pending', 'Waiting for approval'], ['published', 'Live'], ['declined', 'Sent back'], ['archived', 'Closed']] as const
const tab = ref<string>('pending')
const KIND: Record<string, string> = { paid_job: 'Paid job', internship: 'Internship', volunteer: 'Volunteer role', freelance: 'Freelance gig' }

const rows = ref<any[]>([]); const status = ref('idle'); const error = ref(''); const off = ref(false); const busy = ref('')
async function load() {
  if (!chapterId.value) { rows.value = []; status.value = 'ready'; return }
  status.value = 'loading'
  try {
    const r = await api('opportunities', { query: { jobs: 1, chapterId: chapterId.value, status: tab.value } })
    off.value = r.setup === false; rows.value = r.data ?? []; status.value = 'ready'; error.value = ''
  } catch (e: any) { error.value = e.message; status.value = 'error' }
}
watch([chapterId, tab], load, { immediate: true })

const pay = (o: any) => o.pay_type === 'unpaid' ? 'Unpaid' : `${o.pay_type === 'stipend' ? 'Stipend' : 'Paid'}${o.pay_detail ? `: ${o.pay_detail}` : ''}`
const meta = (o: any) => [KIND[o.kind] ?? o.kind, pay(o), [o.work_mode, o.location && `(${o.location})`].filter(Boolean).join(' '), o.hours, o.adults_only && '18+ only'].filter(Boolean).join(' · ')
const href = (u: string) => (/^https?:/i.test(u) ? u : `https://${u}`)

async function decide(o: any, act: 'approve' | 'approve-trust' | 'decline' | 'untrust') {
  let body: any
  if (act === 'untrust') {
    if (!confirm(`Remove verified from ${o.company}? Their future posts will wait for approval.`)) return
    body = { action: 'set-trusted', userId: o.posted_by, trusted: false }
  } else if (act === 'decline') {
    const note = prompt('Why? The employer is emailed this and can fix it:')
    if (note === null) return
    if (!note.trim()) return toast('Add a short reason so they know what to change.')
    body = { action: 'decide', id: o.id, status: 'declined', note }
  } else {
    if (!confirm(`Approve "${o.title}"? Students see it straight away and the employer is emailed.`)) return
    body = { action: 'decide', id: o.id, status: 'published', trust: act === 'approve-trust' }
  }
  busy.value = o.id
  try {
    await api('opportunities', { method: 'POST', body })
    toast(act === 'decline' ? 'Sent back. The employer has been emailed.' : act === 'untrust' ? 'Done.' : 'Approved. Students can see it now.')
    await load()
  } catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Job posts" lede="Companies and people post jobs, internships, volunteer roles and gigs. Check each one before students see it." />
    <AdminScope :cohort="false">
      <div class="tabs" role="tablist"><button v-for="[k, l] in TABS" :key="k" role="tab" class="tab" :aria-selected="tab === k" @click="tab = k">{{ l }}</button></div>
    </AdminScope>

    <HubState skeleton="list" :status="status" :error="error" :rows="3" :empty="off || !rows.length"
      :empty-text="off ? 'Run database/migrations/employers_v1.sql in Supabase first.' : tab === 'pending' ? 'Nothing is waiting for approval.' : 'Nothing here.'" @retry="load">
      <div class="grid gap-3">
        <article v-for="o in rows" :key="o.id" class="card p-5">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0">
              <h3 class="font-semibold">{{ o.title }}</h3>
              <p class="text-sm text-ink/55">{{ meta(o) }}</p>
            </div>
            <span class="text-xs text-ink/45">{{ fmtDate(o.created_at) }}</span>
          </div>
          <p class="my-3 whitespace-pre-wrap text-sm">{{ o.description }}</p>
          <p class="text-sm text-ink/70"><b>{{ o.company }}</b> <span v-if="o.trusted" class="chip chip-on ml-1">Verified</span> · {{ fullName(o) }} · {{ o.email }}
            <template v-if="o.website"> · <a :href="href(o.website)" target="_blank" rel="noopener noreferrer" class="underline">website</a></template></p>
          <p v-if="o.about" class="text-sm text-ink/55">About them: {{ o.about }}</p>
          <p class="text-sm text-ink/55">Apply: <a v-if="o.link" :href="href(o.link)" target="_blank" rel="noopener noreferrer" class="underline">{{ o.link }}</a> {{ o.apply_email }}{{ o.deadline ? ` · by ${fmtDate(o.deadline)}` : '' }}</p>
          <p v-if="o.status === 'declined' && o.reject_note" class="mt-1 text-sm text-coral">Sent back: {{ o.reject_note }}</p>
          <div class="mt-4 flex flex-wrap gap-2">
            <template v-if="o.status === 'pending' || o.status === 'declined'">
              <button class="btn btn-sm btn-ink" :disabled="busy === o.id" @click="decide(o, 'approve')">Approve</button>
              <button v-if="!o.trusted" class="btn btn-sm btn-line" :disabled="busy === o.id" title="Their future posts go live without waiting" @click="decide(o, 'approve-trust')">Approve and trust this employer</button>
            </template>
            <button v-if="o.status === 'pending' || o.status === 'published'" class="btn btn-sm btn-line" :disabled="busy === o.id" @click="decide(o, 'decline')">{{ o.status === 'published' ? 'Take down' : 'Send back' }}</button>
            <button v-if="o.trusted" class="btn btn-sm btn-line" :disabled="busy === o.id" @click="decide(o, 'untrust')">Remove verified</button>
          </div>
        </article>
      </div>
    </HubState>
  </div>
</template>
