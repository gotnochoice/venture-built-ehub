<script setup lang="ts">
// Admin: learn materials. Add templates, recordings and guides per chapter, and order the shared Learn modules.
const toast = useToast()
const { chapterId } = useAdminScope()
const TYPES: Record<string, string> = { template: 'Template', recording: 'Recording', slide: 'Slide deck', guide: 'Guide', article: 'Article', book: 'Book' }

const rows = ref<any[]>([]); const status = ref('idle'); const error = ref('')
async function load() {
  if (!chapterId.value) { rows.value = []; status.value = 'ready'; return }
  status.value = 'loading'
  try { rows.value = (await api('resources', { query: { chapterId: chapterId.value } })).data ?? []; status.value = 'ready'; error.value = '' }
  catch (e: any) { error.value = e.message; status.value = 'error' }
}
watch(chapterId, load, { immediate: true })

// Learn modules are shared by every chapter.
const modules = ref<any[]>([]); const orderId = ref('')
async function loadModules() {
  try { modules.value = (await api('learn')).data ?? []; if (!modules.value.some(m => m.id === orderId.value)) orderId.value = modules.value[0]?.id ?? '' } catch (e: any) { toast(e.message) }
}
onMounted(loadModules)
const orderMod = computed(() => modules.value.find(m => m.id === orderId.value))

const showAdd = ref(false); const saving = ref(false)
const blank = () => ({ title: '', resourceType: 'template', fileUrl: '', visibility: 'all', description: '', learnModuleId: '' })
const form = reactive(blank())
async function add() {
  if (!chapterId.value) return toast('Pick a chapter first.')
  saving.value = true
  try {
    await api('resources', { method: 'POST', body: { ...form, learnModuleId: form.learnModuleId || undefined, chapterId: chapterId.value } })
    toast('Resource added.'); Object.assign(form, blank()); showAdd.value = false; await Promise.all([load(), loadModules()])
  } catch (e: any) { toast(e.message) } finally { saving.value = false }
}

const moving = ref('')
async function reorder(r: any, body: any) {
  moving.value = r.id
  try { await api('resources', { method: 'POST', body: { id: r.id, ...body } }); await loadModules() } catch (e: any) { toast(e.message) } finally { moving.value = '' }
}
const isVideo = (u = '') => /youtu|vimeo|drive\.google/i.test(u)

const modForm = reactive({ moduleNumber: null as number | null, title: '', description: '' }); const showMod = ref(false); const savingMod = ref(false)
async function addModule() {
  savingMod.value = true
  try {
    await api('learn', { method: 'POST', body: { action: 'create-module', ...modForm, moduleNumber: Number(modForm.moduleNumber) } })
    toast('Module added. Every chapter can see it.'); Object.assign(modForm, { moduleNumber: null, title: '', description: '' }); showMod.value = false; await loadModules()
  } catch (e: any) { toast(e.message) } finally { savingMod.value = false }
}
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Learn materials" lede="Add templates, recordings and guides. Pick who can see each one." />
    <AdminScope :cohort="false"><button class="btn btn-sm btn-ink" @click="showAdd = true">Add a resource</button></AdminScope>

    <HubState skeleton="list" :status="status" :error="error" :rows="4" @retry="load">
      <AdminTable :rows="rows" empty="No resources yet." :search="r => `${r.title} ${r.description ?? ''}`"
        :columns="[{ key: 'title', label: 'Title' }, { key: 'resource_type', label: 'Type' }, { key: 'visibility', label: 'Who sees it' }, { key: 'created_at', label: 'Added' }]">
        <template #cell-title="{ row }"><a :href="row.file_url" target="_blank" rel="noopener" class="font-medium hover:underline">{{ row.title }}</a><small v-if="row.description" class="block text-ink/50">{{ row.description }}</small></template>
        <template #cell-resource_type="{ row }">{{ TYPES[row.resource_type] ?? row.resource_type ?? '—' }}</template>
        <template #cell-visibility="{ row }"><span class="chip">{{ row.visibility === 'cohort' ? 'Cohort only' : 'Everyone' }}</span></template>
        <template #cell-created_at="{ row }">{{ row.created_at ? fmtDate(row.created_at) : '—' }}</template>
      </AdminTable>
    </HubState>

    <section class="card mt-6 p-6">
      <div class="flex flex-wrap items-center gap-3">
        <div class="min-w-0 flex-1"><h2 class="font-semibold">Learn modules</h2>
          <p class="mt-1 text-sm text-ink/55">The free, self-paced track, shared by every chapter. Move each video or reading up or down; members see them in this order.</p></div>
        <button class="btn btn-sm btn-line" @click="showMod = true">Add a module</button>
      </div>
      <label v-if="modules.length" class="fld mt-4 max-w-md">Module<select v-model="orderId"><option v-for="m in modules" :key="m.id" :value="m.id">Module {{ m.moduleNumber }}: {{ m.title }} ({{ m.resources.length }})</option></select></label>
      <p v-else class="mt-4 text-sm text-ink/50">No modules yet.</p>
      <p v-if="orderMod && !orderMod.resources.length" class="mt-4 text-sm text-ink/50">No videos or readings in this module yet.</p>
      <ol v-else-if="orderMod" class="mt-4 grid gap-2">
        <li v-for="(r, i) in orderMod.resources" :key="r.id" class="flex flex-wrap items-center gap-2 rounded-2xl bg-paper/70 px-4 py-2.5 text-sm">
          <b class="w-6 text-right text-ink/45">{{ i + 1 }}</b><span class="chip">{{ isVideo(r.fileUrl) ? 'Video' : 'Reading' }}</span>
          <span class="min-w-0 flex-1">{{ r.title }}</span>
          <button class="btn btn-sm btn-line" aria-label="Move up" :disabled="!i || moving === r.id" @click="reorder(r, { action: 'move-learn', direction: 'up' })">▲</button>
          <button class="btn btn-sm btn-line" aria-label="Move down" :disabled="i === orderMod.resources.length - 1 || moving === r.id" @click="reorder(r, { action: 'move-learn', direction: 'down' })">▼</button>
          <select class="field max-w-52 py-1.5" aria-label="Move to module" :value="orderMod.id" :disabled="moving === r.id" @change="reorder(r, { action: 'set-module', learnModuleId: ($event.target as HTMLSelectElement).value })">
            <option v-for="m in modules" :key="m.id" :value="m.id">Module {{ m.moduleNumber }}: {{ String(m.title).slice(0, 40) }}</option>
          </select>
        </li>
      </ol>
    </section>

    <HubModal v-model="showAdd" title="Add a resource">
      <form class="grid gap-3" @submit.prevent="add">
        <label class="fld">Title<input v-model="form.title" required placeholder="e.g. Lean Canvas template"></label>
        <label class="fld">Link<input v-model="form.fileUrl" type="url" required placeholder="https://..."></label>
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="fld">Type<select v-model="form.resourceType"><option v-for="(l, k) in TYPES" :key="k" :value="k">{{ l }}</option></select></label>
          <label class="fld">Who sees it<select v-model="form.visibility"><option value="all">Everyone (Community and Cohort)</option><option value="cohort">Cohort members only</option></select></label>
        </div>
        <label class="fld">Description (optional)<input v-model="form.description" placeholder="What it is and when to use it"></label>
        <label class="fld">Learn module (optional)<select v-model="form.learnModuleId"><option value="">Not part of a module</option><option v-for="m in modules" :key="m.id" :value="m.id">Module {{ m.moduleNumber }}: {{ m.title }}</option></select></label>
        <button class="btn btn-ink justify-self-start" :disabled="saving">{{ saving ? 'Adding…' : 'Add resource' }}</button>
      </form>
    </HubModal>

    <HubModal v-model="showMod" title="Add a learn module">
      <form class="grid gap-3" @submit.prevent="addModule">
        <label class="fld w-28">Number<input v-model.number="modForm.moduleNumber" type="number" min="1" required></label>
        <label class="fld">Title<input v-model="modForm.title" required placeholder="e.g. Find a real problem"></label>
        <label class="fld">Description (optional)<input v-model="modForm.description" placeholder="One line on what it covers"></label>
        <button class="btn btn-ink justify-self-start" :disabled="savingMod">{{ savingMod ? 'Adding…' : 'Add module' }}</button>
      </form>
    </HubModal>
  </div>
</template>
