<script setup lang="ts">
// Admin: build tools members can use. Add and edit tools, and approve or decline the ones members suggest.
const toast = useToast()
const { chapterId } = useAdminScope()
const CAT: Record<string, string> = { design: 'Design', no_code: 'No-code', code: 'Code', ai: 'AI', marketing: 'Marketing', payments: 'Payments', hosting: 'Hosting', data: 'Data', productivity: 'Productivity', other: 'Other' }
const PRICE: Record<string, string> = { free: 'Free', freemium: 'Free to start', paid: 'Paid' }
const TABS = [['published', 'Live'], ['pending', 'Suggested by members'], ['archived', 'Hidden'], ['declined', 'Declined']] as const
const tab = ref<string>('published')

const rows = ref<any[]>([]); const setup = ref(true); const status = ref('idle'); const error = ref(''); const busy = ref('')
async function load() {
  if (!chapterId.value) { rows.value = []; status.value = 'ready'; return }
  status.value = 'loading'
  try {
    const r = await api('tools', { query: { all: 1, chapterId: chapterId.value, status: tab.value } })
    setup.value = r.setup !== false; rows.value = r.data ?? []; status.value = 'ready'; error.value = ''
  } catch (e: any) { error.value = e.message; status.value = 'error' }
}
watch([chapterId, tab], load, { immediate: true })

async function run(key: string, fn: () => Promise<any>, ok: string) {
  busy.value = key
  try { await fn(); toast(ok); await load() } catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
const switchOn = () => run('setup', () => api('tools', { method: 'POST', body: { action: 'setup' } }), 'Build tools is on.')
const seed = () => run('seed', () => api('tools', { method: 'POST', body: { action: 'seed', chapterId: chapterId.value } }), 'Starter tools added. Members can see them now.')
const STATUS_FOR: Record<string, string> = { approve: 'published', show: 'published', decline: 'declined', hide: 'archived' }
const DONE: Record<string, string> = { approve: 'Approved. Members can see it now.', decline: 'Declined.', hide: 'Hidden from members.', show: 'Showing to members again.', delete: 'Deleted.' }
function act(t: any, a: string) {
  if (a === 'delete') { if (!confirm(`Delete ${t.name} for good?`)) return; return run(t.id, () => api(`tools/${t.id}`, { method: 'DELETE' }), DONE.delete) }
  if (a === 'decline' && !confirm(`Decline ${t.name}?`)) return
  return run(t.id, () => api(`tools/${t.id}`, { method: 'PATCH', body: { status: STATUS_FOR[a] } }), DONE[a])
}

// Add or edit form.
const open = ref(false); const editing = ref<any>(null); const saving = ref(false)
const blank = () => ({ name: '', link: '', summary: '', category: 'design', price: 'free', priceNote: '', studentDeal: false })
const form = reactive(blank())
function startAdd() { editing.value = null; Object.assign(form, blank()); open.value = true }
function startEdit(t: any) { editing.value = t; Object.assign(form, { name: t.name, link: t.link, summary: t.summary, category: t.category, price: t.price, priceNote: t.price_note || '', studentDeal: !!t.student_deal }); open.value = true }
async function save() {
  if (!chapterId.value) return toast('Pick a chapter first.')
  saving.value = true
  try {
    if (editing.value) await api(`tools/${editing.value.id}`, { method: 'PATCH', body: { ...form } })
    else await api('tools', { method: 'POST', body: { chapterId: chapterId.value, ...form } })
    toast(editing.value ? 'Saved.' : 'Tool added. Members can see it now.'); open.value = false
    if (tab.value !== 'published' && !editing.value) tab.value = 'published'; else await load()
  } catch (e: any) { toast(e.message) } finally { saving.value = false }
}
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Build tools" lede="Tools that help members build, free or paid. Members can suggest more; you approve them here." />
    <AdminScope :cohort="false"><button class="btn btn-sm btn-ink" :disabled="!setup" @click="startAdd">Add a tool</button></AdminScope>
    <div class="tabs mb-4" role="tablist"><button v-for="[k, l] in TABS" :key="k" role="tab" class="tab" :aria-selected="tab === k" @click="tab = k">{{ l }}</button></div>

    <HubState skeleton="list" :status="status" :error="error" :rows="4" @retry="load">
      <section v-if="!setup" class="card p-8 text-center">
        <p class="text-ink/60">This page has not been switched on yet.</p>
        <button class="btn btn-ink mt-4" :disabled="busy === 'setup'" @click="switchOn">{{ busy === 'setup' ? 'Switching on…' : 'Switch on Build tools' }}</button>
      </section>
      <section v-else-if="!rows.length && tab === 'published'" class="card p-8 text-center">
        <p class="text-ink/60">No tools yet. Add your own, or start with a ready-made list of popular tools. You can edit or hide any of them afterwards.</p>
        <button class="btn btn-ink mt-4" :disabled="busy === 'seed'" @click="seed">{{ busy === 'seed' ? 'Adding…' : 'Add the starter list' }}</button>
      </section>
      <AdminTable v-else :rows="rows" :empty="tab === 'pending' ? 'No suggestions waiting.' : 'Nothing here.'" :search="r => `${r.name} ${r.summary} ${r.link}`"
        :columns="[{ key: 'name', label: 'Tool' }, { key: 'category', label: 'Category' }, { key: 'price', label: 'Price' }, { key: 'actions', label: '', class: 'text-right' }]">
        <template #cell-name="{ row }">
          <b>{{ row.name }}</b> <span v-if="row.student_deal" class="chip bg-mint">Student deal</span>
          <small class="block text-ink/60">{{ row.summary }}</small>
          <a :href="row.link" target="_blank" rel="noopener noreferrer" class="text-xs text-ink/50 hover:underline">{{ row.link }}</a>
          <small v-if="row.by_first" class="block text-ink/50">Suggested by {{ row.by_first }} {{ row.by_last || '' }}</small>
        </template>
        <template #cell-category="{ row }">{{ CAT[row.category] ?? row.category }}</template>
        <template #cell-price="{ row }">{{ PRICE[row.price] ?? row.price }}<small v-if="row.price_note" class="block text-ink/50">{{ row.price_note }}</small></template>
        <template #cell-actions="{ row }">
          <div class="flex flex-wrap justify-end gap-2">
            <template v-if="row.status === 'pending'">
              <button class="btn btn-sm btn-ink" :disabled="busy === row.id" @click="act(row, 'approve')">Approve</button>
              <button class="btn btn-sm btn-line" :disabled="busy === row.id" @click="act(row, 'decline')">Decline</button>
            </template>
            <template v-else>
              <button class="btn btn-sm btn-line" @click="startEdit(row)">Edit</button>
              <button v-if="row.status === 'published'" class="btn btn-sm btn-line" :disabled="busy === row.id" @click="act(row, 'hide')">Hide</button>
              <button v-else class="btn btn-sm btn-line" :disabled="busy === row.id" @click="act(row, 'show')">Show again</button>
              <button class="btn btn-sm btn-line" :disabled="busy === row.id" @click="act(row, 'delete')">Delete</button>
            </template>
          </div>
        </template>
      </AdminTable>
    </HubState>

    <HubModal v-model="open" :title="editing ? `Edit ${editing.name}` : 'Add a tool'">
      <form class="grid gap-3" @submit.prevent="save">
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="fld">Name<input v-model="form.name" maxlength="120" required></label>
          <label class="fld">Link<input v-model="form.link" maxlength="500" required placeholder="https://..."></label>
        </div>
        <label class="fld">What it is good for (one line)<input v-model="form.summary" maxlength="240" required></label>
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="fld">Category<select v-model="form.category"><option v-for="(l, k) in CAT" :key="k" :value="k">{{ l }}</option></select></label>
          <label class="fld">Price<select v-model="form.price"><option value="free">Free</option><option value="freemium">Free to start (paid for more)</option><option value="paid">Paid</option></select></label>
        </div>
        <label class="fld">Price note (optional)<input v-model="form.priceNote" maxlength="160" placeholder="e.g. Free plan has 3 projects"></label>
        <label class="flex items-center gap-2 text-sm"><input v-model="form.studentDeal" type="checkbox"> Has a student discount or free credits</label>
        <button class="btn btn-ink justify-self-start" :disabled="saving">{{ saving ? 'Saving…' : editing ? 'Save changes' : 'Add tool' }}</button>
      </form>
    </HubModal>
  </div>
</template>
