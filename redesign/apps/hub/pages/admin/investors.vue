<script setup lang="ts">
// Admin: members asking to be listed for investors, investor and mentor applications, and intro requests. Nothing shows until approved.
const toast = useToast()
const TABS = [['listing', 'Listing requests'], ['partner', 'Investor and mentor applications'], ['intro', 'Intro requests']] as const
type Kind = typeof TABS[number][0]
const tab = ref<Kind>('listing')
const QUERY: Record<Kind, string> = { listing: 'listings', partner: 'applications', intro: 'intros' }

const rows = ref<any[]>([]); const status = ref('idle'); const error = ref(''); const busy = ref('')
async function load() {
  status.value = 'loading'
  try { rows.value = (await api('partners', { query: { admin: QUERY[tab.value] } })).data ?? []; status.value = 'ready'; error.value = '' }
  catch (e: any) { error.value = /not switched on/i.test(e.message) ? `${e.message} Run database/migrations/partners_v1.sql in Supabase, then reload.` : e.message; status.value = 'error' }
}
watch(tab, load, { immediate: true })

const pending = (r: any) => r.status === 'pending'
const keyOf = (r: any) => (tab.value === 'listing' ? r.user_id : r.id)
const href = (u: string) => (/^https?:/i.test(u) ? u : `https://${u}`)
const STATUS: Record<string, string> = { pending: 'Waiting', approved: 'Approved', declined: 'Declined', introduced: 'Introduced' }

async function decide(r: any, to: string) {
  const note = prompt(to === 'declined' ? 'Reason (the member or partner may see this):' : 'Add a note (optional):', '')
  if (note === null) return
  const id = keyOf(r)
  const body = tab.value === 'listing' ? { action: 'decide-listing', userId: id, status: to, note }
    : tab.value === 'partner' ? { action: 'decide-partner', id, status: to, note } : { action: 'decide-intro', id, status: to, note }
  busy.value = id
  try { await api('partners', { method: 'POST', body }); toast(to === 'declined' ? 'Declined' : to === 'introduced' ? 'Marked introduced' : 'Approved'); await load() }
  catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Mentors & investors" lede="Members ask to be listed; investors and mentors apply for access. Nothing is shown until you approve. Investors cannot contact members: you introduce people by hand." />
    <div class="tabs mb-4" role="tablist"><button v-for="[k, l] in TABS" :key="k" role="tab" class="tab" :aria-selected="tab === k" @click="tab = k">{{ l }}</button></div>
    <p v-if="tab === 'intro'" class="mb-3 text-sm text-ink/55">Email both people yourself, then mark it Introduced. Ask the member first if you are unsure.</p>

    <HubState skeleton="list" :status="status" :error="error" :rows="3" :empty="!rows.length" :empty-text="tab === 'listing' ? 'No listing requests yet.' : tab === 'partner' ? 'No applications yet.' : 'No intro requests yet.'" @retry="load">
      <div class="grid gap-3">
        <article v-for="r in rows" :key="keyOf(r)" class="card p-5">
          <div class="flex flex-wrap items-start gap-4">
            <div class="min-w-0 flex-1 text-sm">
              <!-- Listing request from a member -->
              <template v-if="tab === 'listing'">
                <p class="font-semibold">{{ fullName(r) }} <span class="font-normal text-ink/55">· {{ r.email }}</span></p>
                <p class="text-ink/55">{{ [r.department, r.year_level].filter(Boolean).join(' · ') }}</p>
                <p v-if="r.pitch" class="mt-2">{{ r.pitch }}</p>
                <p v-if="r.seeking?.length" class="text-ink/55">Looking for: {{ r.seeking.join(', ') }}</p>
                <p class="mt-2">{{ r.project?.name ? `${r.project.name} (${r.project.stage || ''})` : 'No project' }}<span v-if="r.project?.problem" class="block text-ink/55">{{ r.project.problem }}</span></p>
                <p v-if="r.checklist?.items" class="text-ink/55">{{ r.checklist.items.filter((i: any) => i.met).length }}/{{ r.checklist.items.length }} checks</p>
              </template>
              <!-- Investor or mentor application -->
              <template v-else-if="tab === 'partner'">
                <p class="font-semibold">{{ fullName(r) }} <span class="font-normal text-ink/55">· {{ r.email }}</span></p>
                <p class="text-ink/55">{{ roleLabel(r.kind) }}{{ [r.organisation, r.title].filter(Boolean).length ? ` · ${[r.organisation, r.title].filter(Boolean).join(', ')}` : '' }}</p>
                <a v-if="r.website" :href="href(r.website)" target="_blank" rel="noopener" class="underline">{{ r.website }}</a>
                <p v-if="r.focus" class="text-ink/55">Focus: {{ r.focus }}</p>
                <p v-if="r.why" class="mt-2 whitespace-pre-wrap">{{ r.why }}</p>
              </template>
              <!-- Intro request -->
              <template v-else>
                <p><b>{{ r.partner_first }} {{ r.partner_last }}</b> ({{ roleLabel(r.partner_role) }}) <span class="text-ink/55">· {{ r.partner_email }}{{ r.partner_org ? ` · ${r.partner_org}` : '' }}</span></p>
                <p>wants to meet <b>{{ r.member_first }} {{ r.member_last }}</b> <span class="text-ink/55">· {{ r.member_email }}</span></p>
                <p v-if="r.member_pitch" class="text-ink/55">{{ r.member_pitch }}</p>
                <p class="mt-2 whitespace-pre-wrap">{{ r.note }}</p>
                <p class="text-ink/45">{{ fmtDate(r.created_at) }}</p>
              </template>
              <p v-if="r.admin_note" class="mt-2 text-ink/55">Note: {{ r.admin_note }}</p>
            </div>
            <div class="flex flex-col items-end gap-2">
              <span class="chip" :class="{ 'chip-on': r.status === 'approved' || r.status === 'introduced' }">{{ STATUS[r.status] ?? r.status }}</span>
              <div class="flex flex-wrap gap-2">
                <template v-if="pending(r)">
                  <button class="btn btn-sm btn-ink" :disabled="busy === keyOf(r)" @click="decide(r, tab === 'intro' ? 'introduced' : 'approved')">{{ tab === 'intro' ? 'Mark introduced' : 'Approve' }}</button>
                  <button class="btn btn-sm btn-line" :disabled="busy === keyOf(r)" @click="decide(r, 'declined')">Decline</button>
                </template>
                <button v-else-if="tab !== 'intro' && r.status === 'approved'" class="btn btn-sm btn-line" :disabled="busy === keyOf(r)" @click="decide(r, 'declined')">Remove</button>
              </div>
            </div>
          </div>
        </article>
      </div>
    </HubState>
  </div>
</template>
