<script setup lang="ts">
// Admin: post announcements to a chapter (optionally emailed, optionally asking a question), see answers, and set automatic updates.
const toast = useToast()
const { chapterId } = useAdminScope()

// Automatic updates
const UPD: [string, string][] = [['session', 'A new session is scheduled'], ['assignment', 'A new assignment is posted'], ['job', 'A job or internship goes live'], ['opportunity', 'A new opportunity is added'], ['tool', 'A new tool is added'], ['cofounder', 'A member posts on the co-founder board']]
const upd = ref<any>(null)
async function loadUpd() { try { upd.value = (await api('announcements', { query: { settings: 1 } })).data } catch { upd.value = null } }
async function toggleUpd(k: string, on: boolean) {
  const settings = { ...upd.value.settings, [k]: on }
  try { await api('announcements', { method: 'POST', body: { action: 'update-settings', settings } }); upd.value.settings = settings; toast('Saved') } catch (e: any) { toast(e.message) }
}
onMounted(loadUpd)

// List
const rows = ref<any[]>([]); const setup = ref(false); const status = ref('idle'); const error = ref(''); const busy = ref('')
async function load() {
  if (!chapterId.value) { rows.value = []; status.value = 'ready'; return }
  if (status.value !== 'ready') status.value = 'loading'
  try { const r = await api('announcements', { query: { all: 1, chapterId: chapterId.value } }); rows.value = r.data ?? []; setup.value = !!r.setup; status.value = 'ready'; error.value = '' }
  catch (e: any) { error.value = e.message; status.value = 'error' }
}
watch(chapterId, () => { status.value = 'idle'; load() }, { immediate: true })

async function run(a: any, body: any, done?: (r: any) => string) {
  busy.value = a.id
  try { const r = await api('announcements', { method: 'POST', body: { id: a.id, ...body } }); if (done) toast(done(r)); await load() }
  catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
function emailMore(a: any) {
  if (!confirm(a.email ? `Email the next batch of members (${a.email.remaining} left)?` : 'Email this announcement to the members it was posted for?')) return
  run(a, { action: 'email-more' }, r => r?.ok === false ? r.reason : `Emailed ${r.sent} member${r.sent === 1 ? '' : 's'}${r.failed ? `, ${r.failed} failed` : ''}${r.remaining ? `. ${r.remaining} still to go.` : '. That is everyone.'}`)
}
function remove(a: any) {
  if (!confirm(`Delete "${a.title}"? Members stop seeing it and any answers are removed. Emails already sent cannot be taken back.`)) return
  run(a, { action: 'delete' }, () => 'Deleted')
}
const popOn = (a: any) => !!(a.popup && a.popup_required)
function togglePopup(a: any) { const on = !popOn(a); run(a, { action: 'set-popup', popup: on, popupRequired: on }, () => on ? 'Members must now answer it' : 'Pop-up stopped') }

// Write / edit
const open = ref(false); const saving = ref(false); const editing = ref<any>(null); const ask = ref(false)
const blank = () => ({ title: '', body: '', audience: 'all', email: true, question: '', options: '', popup: true, popupRequired: true })
const form = reactive(blank())
function startNew() { Object.assign(form, blank()); tpl.value = ''; editing.value = null; ask.value = false; open.value = true }
function startEdit(a: any) { Object.assign(form, blank(), { title: a.title, body: a.body || '', question: a.question || '' }); editing.value = a; open.value = true }
async function save() {
  if (!form.title.trim() || !form.body.trim()) return toast('Add a title and a message.')
  saving.value = true
  try {
    if (editing.value) {
      await api('announcements', { method: 'POST', body: { action: 'edit', id: editing.value.id, title: form.title, body: form.body, question: form.question } }); toast('Saved')
    } else {
      if (form.email && !confirm('Post this and email it to members now?')) return
      const res = await api('announcements', { method: 'POST', body: { chapterId: chapterId.value, title: form.title, body: form.body, audience: form.audience, email: form.email,
        popup: ask.value && form.popup, popupRequired: ask.value && form.popupRequired, question: ask.value ? form.question : '', options: ask.value ? form.options.split(',').map(x => x.trim()).filter(Boolean) : [] } })
      const em = res?.email
      toast('Posted.' + (em ? (em.ok === false ? ` ${em.reason}` : ` Emailed ${em.sent}${em.remaining ? `, ${em.remaining} still to go` : ''}.`) : ''))
    }
    open.value = false; await load()
  } catch (e: any) { toast(e.message) } finally { saving.value = false }
}

// Answers to a question
const ans = ref<any>(null); const ansOpen = ref(false); const ansTab = ref<'done' | 'pending'>('done')
async function showAnswers(a: any) {
  ans.value = null; ansTab.value = 'done'; ansOpen.value = true
  try { ans.value = (await api('announcements', { query: { answers: a.id } })).data } catch (e: any) { toast(e.message); ansOpen.value = false }
}
function csv() {
  const q = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const text = [['Name', 'Email', 'Pathway', 'Answer'].map(q).join(',')].concat(ans.value.answers.map((x: any) => [fullName(x), x.email, x.role, x.choice].map(q).join(','))).join('\n')
  const el = document.createElement('a'); el.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); el.download = 'announcement-answers.csv'; el.click(); URL.revokeObjectURL(el.href)
}
// Ready-made templates, word for word from the classic admin. Picking one fills the form.
const TEMPLATES: Record<string, any> = {
  leaderboard: { audience: 'cohort', title: 'The leaderboard is part of the programme',
    body: 'Every Club and Cohort member now appears on their programme\'s leaderboard with their name and an effort score. It is part of taking part, so nobody needs to switch it on. Your score comes from your My Journey entries, session check-ins and approved work over the last 90 days. Only members of your own programme in your chapter can see the board. Log something in My Journey today to start climbing.' },
  guidelines: { audience: 'all', title: 'A reminder of our Community Guidelines',
    body: 'Venture Built is a place to learn and build together, and some members are under 18. Be respectful, no harassment or spam, keep it appropriate, protect other people\'s privacy, and be yourself. If anything feels off, use Report. You will not get in trouble for reporting in good faith. You can read the full guidelines from the Community page.' },
  privacy: { audience: 'all', title: 'You control your privacy',
    body: 'Open Privacy in the menu to choose who can see your profile: everyone in the hub, only your name and pathway, or hidden from the Directory and search. You can also choose who can send you connection requests, and block anyone from their profile, a chat or a Community message. Nobody ever sees your email address.' },
  tshirt: { audience: 'all', title: 'What is your T-shirt size?', question: 'What is your T-shirt size?', options: 'S, M, L, XL, XXL',
    body: 'We are getting Venture Built T-shirts made. Please pick your size below so we order the right one for you. You can change your answer any time before we place the order.' },
  welcome: { audience: 'all', title: 'Welcome to Venture Built',
    body: 'Welcome! Start with the Get started checklist on your dashboard. You do not need a startup or any skills to belong here. Say hi in Community, explore Problems to Solve and Opportunities, and connect with other members in the Directory. Use Search (or press /) to find people, projects and rooms.' },
}
const TEMPLATE_NAMES: [string, string][] = [['leaderboard', 'The leaderboard is part of the programme (Club and Cohort)'], ['guidelines', 'A reminder of our Community Guidelines'], ['privacy', 'You control your privacy'], ['welcome', 'Welcome to the hub'], ['tshirt', 'Ask for T-shirt sizes']]
const tpl = ref('')
function applyTemplate() {
  const t = TEMPLATES[tpl.value]; if (!t) return
  Object.assign(form, { title: t.title, body: t.body, audience: t.audience })
  if (t.question) { ask.value = true; Object.assign(form, { question: t.question, options: t.options }) }
}
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Announcements" lede="Post an update to everyone in the chapter, or just Cohort members." />
    <AdminScope :cohort="false"><button class="btn btn-sm btn-ink" :disabled="!chapterId" @click="startNew">Write an announcement</button></AdminScope>

    <section v-if="upd" class="card mb-4 p-5">
      <h2 class="font-semibold">Automatic updates</h2>
      <p class="mb-3 text-sm text-ink/55">When any of these happen, the Hub posts an update here and emails the right members.</p>
      <div class="grid gap-2 sm:grid-cols-2">
        <label v-for="[k, l] in UPD" :key="k" class="flex items-center gap-2 text-sm"><input type="checkbox" :checked="upd.settings?.[k] !== false" :disabled="!upd.ready" @change="toggleUpd(k, ($event.target as HTMLInputElement).checked)"> {{ l }}</label>
      </div>
      <p class="mt-3 text-xs text-ink/55">{{ !upd.ready ? 'Not switched on yet. Run the setup check on Admin home and click Fix it for me.' : !upd.emailReady ? 'Updates show here, but email is not set up yet.' : `At most ${upd.dailyCap} emails go out a day; the rest are sent the next morning.` }}</p>
    </section>

    <HubState skeleton="list" :status="status" :error="error" :rows="3" :empty="!rows.length" empty-text="No announcements yet." @retry="load">
      <AdminTable :rows="rows" :search="a => `${a.title} ${a.body}`" :columns="[{ key: 'title', label: 'Title' }, { key: 'audience', label: 'Audience' }, { key: 'created_at', label: 'Posted' }, { key: 'mail', label: 'Email' }, { key: 'q', label: 'Answers' }, { key: 'x', label: '' }]">
        <template #cell-title="{ row }"><b>{{ row.title }}</b><span v-if="row.question" class="block text-xs text-ink/55">Asks: {{ row.question }}</span></template>
        <template #cell-audience="{ row }">{{ row.audience === 'cohort' ? 'Cohort only' : 'Everyone' }}</template>
        <template #cell-created_at="{ row }">{{ fmtDate(row.created_at) }}</template>
        <template #cell-mail="{ row }">
          <span v-if="!setup" class="text-ink/55">Hub only</span>
          <template v-else-if="row.email && row.email.remaining > 0">{{ row.email.sent }} of {{ row.email.total }} emailed <button class="btn btn-sm btn-line ml-1" :disabled="busy === row.id" @click="emailMore(row)">Email the rest ({{ row.email.remaining }})</button></template>
          <span v-else-if="row.email">{{ row.email.total ? `All ${row.email.total} emailed` : 'No one to email' }}</span>
          <button v-else class="btn btn-sm btn-line" :disabled="busy === row.id" @click="emailMore(row)">Email it</button>
        </template>
        <template #cell-q="{ row }">
          <span v-if="!row.question" class="text-ink/55">No question</span>
          <div v-else class="flex flex-wrap items-center gap-2">
            <span v-if="row.popup" class="chip">{{ row.popup_required ? 'Pop-up, must answer' : 'Pop-up' }}</span>
            <span>{{ row.answered || 0 }} answered</span>
            <button class="btn btn-sm btn-line" @click="showAnswers(row)">View</button>
            <button class="btn btn-sm btn-line" :disabled="busy === row.id" @click="togglePopup(row)">{{ popOn(row) ? 'Stop the pop-up' : 'Make it a must-answer pop-up' }}</button>
          </div>
        </template>
        <template #cell-x="{ row }">
          <div class="flex justify-end gap-2 whitespace-nowrap"><button class="btn btn-sm btn-line" @click="startEdit(row)">Edit</button><button class="btn btn-sm btn-line text-coral" :disabled="busy === row.id" @click="remove(row)">Delete</button></div>
        </template>
      </AdminTable>
    </HubState>

    <HubModal v-model="open" :title="editing ? 'Edit announcement' : 'Write an announcement'" wide>
      <form class="grid gap-3" @submit.prevent="save">
        <label v-if="!editing" class="fld max-w-md">Start from a template (optional)<select v-model="tpl" @change="applyTemplate"><option value="">Write my own</option><option v-for="[k, l] in TEMPLATE_NAMES" :key="k" :value="k">{{ l }}</option></select></label>
        <label class="fld">Title<input v-model="form.title" required></label>
        <label class="fld">Message<textarea v-model="form.body" rows="5" required /></label>
        <label v-if="editing && editing.question" class="fld">Question (the choices stay the same)<input v-model="form.question" maxlength="200"></label>
        <template v-if="!editing">
          <label class="fld max-w-xs">Audience<select v-model="form.audience"><option value="all">Everyone in the chapter</option><option value="cohort">Cohort members only</option></select></label>
          <label class="flex items-center gap-2 text-sm"><input v-model="form.email" type="checkbox"> Also email it (people with a confirmed email who have not turned announcement emails off)</label>
          <button type="button" class="btn btn-sm btn-line justify-self-start" @click="ask = !ask">{{ ask ? 'Remove the question' : '+ Ask a question' }}</button>
          <div v-if="ask" class="grid gap-3 rounded-2xl bg-paper/70 p-4">
            <button type="button" class="btn btn-sm btn-line justify-self-start" @click="Object.assign(form, { question: 'What is your T-shirt size?', options: 'S, M, L, XL, XXL' })">Use T-shirt sizes</button>
            <label class="fld">Question<input v-model="form.question" maxlength="200" placeholder="What is your T-shirt size?"></label>
            <label class="fld">Choices (separate with commas, 2 to 8)<input v-model="form.options" placeholder="S, M, L, XL, XXL"></label>
            <label class="flex items-center gap-2 text-sm"><input v-model="form.popup" type="checkbox"> Show it as a pop-up until they answer</label>
            <label class="flex items-center gap-2 text-sm"><input v-model="form.popupRequired" type="checkbox"> They must answer before they can continue</label>
          </div>
        </template>
        <button class="btn btn-ink" :disabled="saving">{{ editing ? 'Save' : 'Post announcement' }}</button>
      </form>
    </HubModal>

    <HubModal v-model="ansOpen" :title="ans?.question ?? 'Answers'" wide>
      <HubSkeleton v-if="!ans" variant="list" :rows="3" />
      <template v-else>
        <p class="mb-3 text-sm text-ink/55">{{ ans.answered }} of {{ ans.audience }} members answered.</p>
        <div class="mb-4 flex flex-wrap gap-2">
          <div v-for="op in ans.options" :key="op" class="card min-w-20 flex-1 p-3 text-center"><p class="text-xl font-bold">{{ ans.counts?.[op] || 0 }}</p><p class="text-xs text-ink/55">{{ op }}</p></div>
        </div>
        <div class="mb-3 flex flex-wrap items-center gap-2">
          <div class="tabs" role="tablist">
            <button role="tab" class="tab" :aria-selected="ansTab === 'done'" @click="ansTab = 'done'">Answered ({{ ans.answered }})</button>
            <button role="tab" class="tab" :aria-selected="ansTab === 'pending'" @click="ansTab = 'pending'">Not yet ({{ (ans.pending || []).length }})</button>
          </div>
          <button class="btn btn-sm btn-ink ml-auto" @click="csv">Download CSV</button>
        </div>
        <AdminTable v-if="ansTab === 'done'" :rows="ans.answers" row-key="email" empty="No answers yet." :search="x => `${fullName(x)} ${x.choice}`" :columns="[{ key: 'name', label: 'Name' }, { key: 'choice', label: 'Answer' }]">
          <template #cell-name="{ row }">{{ fullName(row) }}</template>
        </AdminTable>
        <AdminTable v-else :rows="ans.pending || []" row-key="email" empty="Everyone has answered." :columns="[{ key: 'name', label: 'Name' }, { key: 'role', label: 'Pathway' }, { key: 'email', label: 'Email' }]">
          <template #cell-name="{ row }">{{ fullName(row) }}</template>
          <template #cell-role="{ row }">{{ roleLabel(row.role) }}</template>
        </AdminTable>
      </template>
    </HubModal>
  </div>
</template>
