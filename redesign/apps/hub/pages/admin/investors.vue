<script setup lang="ts">
// Admin: members asking to be listed for investors, investor and mentor applications, and intro requests. Nothing shows until approved.
const toast = useToast()
const TABS = [['listing', 'Listing requests'], ['partner', 'Investor and mentor applications'], ['intro', 'Intro requests']] as const
type Kind = typeof TABS[number][0]
const tab = ref<Kind>('listing')
// Which ones to show: approved and declined ones stay readable, with everything they wrote.
const SHOW = [['pending', 'Waiting'], ['approved', 'Approved'], ['declined', 'Declined'], ['all', 'All']] as const
const show = ref<string>('pending')
const QUERY: Record<Kind, string> = { listing: 'listings', partner: 'applications', intro: 'intros' }

const rows = ref<any[]>([]); const status = ref('idle'); const error = ref(''); const busy = ref('')
async function load() {
  status.value = 'loading'
  try { rows.value = (await api('partners', { query: { admin: QUERY[tab.value], status: tab.value === 'intro' && show.value === 'approved' ? 'introduced' : show.value } })).data ?? []; status.value = 'ready'; error.value = '' }
  catch (e: any) { error.value = /not switched on/i.test(e.message) ? `${e.message} Run database/migrations/partners_v1.sql in Supabase, then reload.` : e.message; status.value = 'error' }
}
watch([tab, show], load, { immediate: true })

const pending = (r: any) => r.status === 'pending'
const keyOf = (r: any) => (tab.value === 'listing' ? r.user_id : r.id)
const href = (u: string) => (/^https?:/i.test(u) ? u : `https://${u}`)
const STATUS: Record<string, string> = { pending: 'Waiting', approved: 'Approved', declined: 'Declined', introduced: 'Introduced' }
const yesList = (v: any) => (Array.isArray(v) ? v : String(v || '').replace(/^\{|\}$/g, '').split(',')).map((x: string) => String(x).replace(/^"|"$/g, '').trim()).filter(Boolean).join(', ')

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
    <div class="tabs mb-3" role="tablist"><button v-for="[k, l] in TABS" :key="k" role="tab" class="tab" :aria-selected="tab === k" @click="tab = k">{{ l }}</button></div>
    <div class="mb-4 flex flex-wrap gap-2"><button v-for="[k, l] in SHOW" :key="k" class="chip" :class="show === k ? 'bg-ink text-white' : 'bg-white ring-1 ring-ink/10'" @click="show = k">{{ tab === 'intro' && k === 'approved' ? 'Introduced' : l }}</button></div>
    <p v-if="tab === 'intro'" class="mb-3 text-sm text-ink/55">Email both people yourself, then mark it Introduced. Ask the member first if you are unsure.</p>

    <HubState skeleton="list" :status="status" :error="error" :rows="3" :empty="!rows.length" :empty-text="tab === 'listing' ? 'No listing requests yet.' : tab === 'partner' ? 'No applications yet.' : 'No intro requests yet.'" @retry="load">
      <div class="grid gap-3">
        <article v-for="r in rows" :key="keyOf(r)" class="card p-5">
          <div class="flex flex-wrap items-start gap-4">
            <div class="min-w-0 flex-1 basis-64 text-sm">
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
                <p v-if="r.why" class="mt-2 whitespace-pre-wrap break-words">{{ r.why }}</p>
                <p class="mt-1 text-ink/45">Applied {{ fmtDate(r.created_at) }}<template v-if="r.decided_at"> · decided {{ fmtDate(r.decided_at) }}</template></p>
                <details v-if="r.site" class="mt-3 rounded-2xl bg-paper/70 p-3">
                  <summary class="cursor-pointer font-medium">Their website mentor application ({{ fmtDate(r.site.created_at) }})</summary>
                  <dl class="mt-2 grid gap-2">
                    <div v-if="r.site.role_title"><dt class="text-ink/50">Current role</dt><dd>{{ r.site.role_title }}</dd></div>
                    <div v-if="r.site.phone"><dt class="text-ink/50">Phone</dt><dd>{{ r.site.phone }}</dd></div>
                    <div v-if="r.site.linkedin_url"><dt class="text-ink/50">LinkedIn</dt><dd><a :href="href(r.site.linkedin_url)" target="_blank" rel="noopener" class="break-all underline">{{ r.site.linkedin_url }}</a></dd></div>
                    <div v-if="r.site.mentor_path"><dt class="text-ink/50">Their path</dt><dd>{{ r.site.mentor_path }}</dd></div>
                    <div v-if="r.site.built_or_backed"><dt class="text-ink/50">What they have built or backed</dt><dd class="whitespace-pre-wrap break-words">{{ r.site.built_or_backed }}</dd></div>
                    <div v-if="yesList(r.site.help_types) || r.site.help_types_other"><dt class="text-ink/50">How they can help</dt><dd>{{ [yesList(r.site.help_types), r.site.help_types_other].filter(Boolean).join(', ') }}</dd></div>
                    <div v-if="r.site.availability"><dt class="text-ink/50">Availability</dt><dd>{{ r.site.availability }}</dd></div>
                    <div v-if="r.site.sponsor_interest"><dt class="text-ink/50">Interested in sponsoring</dt><dd>{{ r.site.sponsor_interest }}</dd></div>
                    <div v-if="r.site.something_else"><dt class="text-ink/50">Anything else</dt><dd class="whitespace-pre-wrap break-words">{{ r.site.something_else }}</dd></div>
                  </dl>
                </details>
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
