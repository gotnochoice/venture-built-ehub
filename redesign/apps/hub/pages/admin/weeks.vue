<script setup lang="ts">
// Admin: a cohort's weekly plan. Add, rename or remove weeks; keep private notes per week; add and edit each week's sessions and assignments.
const toast = useToast()
const { cohortId } = useAdminScope()
const FORMAT: Record<string, string> = { masterclass: 'Masterclass', webinar: 'Webinar', grand_pitch: 'Grand Pitch' }
const weekLabel = (w: any) => w.week_number === 99 ? 'Final' : `Week ${pad2(w.week_number)}`
// Times are typed and shown in Lagos time (WAT, UTC+1, no daylight saving).
const toInput = (iso?: string | null) => { if (!iso) return ''; const d = new Date(iso); return isNaN(+d) ? '' : d.toLocaleString('sv-SE', { timeZone: 'Africa/Lagos' }).replace(' ', 'T').slice(0, 16) }
const toIso = (v: string) => v ? new Date(`${v.slice(0, 16)}:00+01:00`).toISOString() : null
const lagos = (iso: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))

const weeks = ref<any[]>([]); const status = ref('idle'); const error = ref(''); const busy = ref('')
const notes = reactive<Record<string, { body: string; last: string; state: string; timer?: any }>>({}); const notesOff = ref('')
const open = ref('')
async function load() {
  if (!cohortId.value) { weeks.value = []; status.value = 'ready'; return }
  if (!weeks.value.length) status.value = 'loading'
  try { weeks.value = (await api('weeks', { query: { cohortId: cohortId.value } })).data ?? []; status.value = 'ready'; error.value = '' }
  catch (e: any) { error.value = e.message; status.value = 'error'; return }
  try {
    const n = (await api('weeks', { query: { notes: 1, cohortId: cohortId.value } })).data ?? {}; notesOff.value = ''
    for (const w of weeks.value) { const x = n[w.id]; notes[w.id] = { body: x?.body ?? '', last: x?.body ?? '', state: x ? `Last saved ${fmtWhen(x.updatedAt)}${x.by ? ' by ' + x.by : ''}` : '' } }
  } catch (e: any) { notesOff.value = e.message }
}
watch(cohortId, () => { weeks.value = []; open.value = ''; load() }, { immediate: true })

// ---- weeks ----
const add = reactive({ number: '', title: '', format: 'masterclass' })
async function addWeek() {
  busy.value = 'add'
  try { await api('weeks', { method: 'POST', body: { action: 'create-week', cohortId: cohortId.value, weekNumber: add.number || undefined, title: add.title, format: add.format } }); toast('Week added'); add.number = ''; add.title = ''; await load() }
  catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
const edit = reactive<Record<string, { number: number; title: string; format: string }>>({})
function toggle(w: any) {
  if (open.value === w.id) { open.value = ''; return }
  open.value = w.id; edit[w.id] = { number: w.week_number, title: w.title, format: w.format }; loadSessions(w.id); loadAssignments(w.id)
}
async function saveWeek(w: any) {
  busy.value = `w-${w.id}`
  try { const e = edit[w.id]!; await api('weeks', { method: 'POST', body: { action: 'update-week', weekId: w.id, weekNumber: Number(e.number), title: e.title, format: e.format } }); toast('Week saved'); await load() }
  catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
async function removeWeek(w: any) {
  if (!confirm(`Remove ${weekLabel(w)} "${w.title}"?`)) return
  busy.value = `w-${w.id}`
  const send = (confirmed?: boolean) => api('weeks', { method: 'POST', body: { action: 'delete-week', weekId: w.id, confirm: confirmed || undefined } })
  try { await send(); toast('Week removed'); open.value = ''; await load() }
  catch (e: any) {
    // The server refuses when the week still has sessions or work in it; ask once more before removing everything.
    if (/Move them|confirm/.test(e.message) && confirm(`${e.message}\n\nRemove it anyway, together with everything in it? This cannot be undone.`)) {
      try { await send(true); toast('Week removed'); open.value = ''; await load() } catch (e2: any) { toast(e2.message) }
    } else if (!/Move them|confirm/.test(e.message)) toast(e.message)
  } finally { busy.value = '' }
}

// ---- private notes per week (save a moment after typing stops) ----
const TEMPLATE = 'Date and place:\nSpeaker or guest:\nWho was there / who was missing:\nWho pitched, and how it went:\nWhat we covered:\nWhat went well:\nWhat to fix next time:\nFollow-ups (who does what, by when):\n'
function typed(id: string) { const n = notes[id]!; n.state = 'Typing…'; clearTimeout(n.timer); n.timer = setTimeout(() => saveNote(id), 1200) }
async function saveNote(id: string) {
  const n = notes[id]; if (!n) return; clearTimeout(n.timer); if (n.body === n.last) return
  const text = n.body; n.state = 'Saving…'
  try { await api('weeks', { method: 'POST', body: { action: 'save-notes', weekId: id, body: text } }); n.last = text; n.state = 'Saved just now' }
  catch (e: any) { n.state = 'Not saved: ' + e.message }
}
function insertTemplate(id: string) { const n = notes[id]!; n.body = n.body.trim() ? n.body.replace(/\s*$/, '') + '\n\n' + TEMPLATE : TEMPLATE; typed(id) }
onBeforeUnmount(() => Object.keys(notes).forEach(saveNote))

// ---- sessions ----
const sessions = reactive<Record<string, any[] | string>>({})
async function loadSessions(weekId: string) { try { sessions[weekId] = (await api('sessions', { query: { weekId } })).data ?? [] } catch (e: any) { sessions[weekId] = e.message } }
const newSes = reactive<Record<string, any>>({}); const ns = (id: string) => (newSes[id] ??= { title: '', starts: '', location: '', link: '', scope: '' })
async function addSession(weekId: string) {
  const f = ns(weekId); busy.value = `s-${weekId}`
  try { await api('sessions', { method: 'POST', body: { weekId, title: f.title, startsAt: toIso(f.starts), location: f.location || null, meetingLink: f.link || null, scope: f.scope || undefined } }); toast('Session added'); newSes[weekId] = null; ns(weekId); loadSessions(weekId) }
  catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
const sesEdit = ref<any>(null)
const editSession = (s: any, weekId: string) => { sesEdit.value = sesEdit.value?.id === s.id ? null : { id: s.id, from: weekId, title: s.title, weekId, starts: toInput(s.starts_at), ends: toInput(s.ends_at), location: s.location || '', link: s.meeting_link || '', scope: s.scope === 'network' ? 'network' : 'chapter', rec: s.recording_url || '' } }
async function saveSession() {
  const f = sesEdit.value; busy.value = `se-${f.id}`
  try {
    await api('sessions', { method: 'POST', body: { action: 'update', id: f.id, title: f.title, startsAt: toIso(f.starts), endsAt: toIso(f.ends), location: f.location, meetingLink: f.link, recordingUrl: f.rec, weekId: f.weekId, scope: f.scope } })
    toast('Session saved'); sesEdit.value = null; loadSessions(f.from); if (f.weekId !== f.from) loadSessions(f.weekId)
  } catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
async function removeSession(s: any, weekId: string) {
  if (!confirm(`Remove "${s.title}" (${lagos(s.starts_at)})?\n\nIts RSVPs and check-ins are removed with it. This cannot be undone.`)) return
  busy.value = `se-${s.id}`
  try { await api('sessions', { method: 'POST', body: { action: 'delete', id: s.id } }); toast('Session removed'); loadSessions(weekId) } catch (e: any) { toast(e.message) } finally { busy.value = '' }
}

// ---- assignments ----
const assignments = reactive<Record<string, any[] | string>>({})
async function loadAssignments(weekId: string) { try { assignments[weekId] = (await api('assignments', { query: { weekId } })).data ?? [] } catch (e: any) { assignments[weekId] = e.message } }
const newAsg = reactive<Record<string, any>>({}); const na = (id: string) => (newAsg[id] ??= { title: '', brief: '' })
async function addAssignment(weekId: string) {
  const f = na(weekId); busy.value = `a-${weekId}`
  try { await api('assignments', { method: 'POST', body: { weekId, title: f.title, brief: f.brief || null } }); toast('Assignment added'); newAsg[weekId] = null; na(weekId); loadAssignments(weekId) }
  catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
const asgEdit = ref<any>(null)
const editAssignment = (a: any, weekId: string) => { asgEdit.value = asgEdit.value?.id === a.id ? null : { id: a.id, from: weekId, lesson: a.kind === 'lesson', title: a.title, brief: a.brief || '', section: a.pitch_section || '', template: a.template_url || '', weekId, opens: toInput(a.opens_at), due: toInput(a.due_at) } }
async function saveAssignment() {
  const f = asgEdit.value; busy.value = `ae-${f.id}`
  const body: any = { action: 'update', id: f.id, title: f.title, brief: f.brief, pitchSection: f.section, templateUrl: f.template, weekId: f.weekId }
  if (f.lesson) { body.opensAt = toIso(f.opens); body.dueAt = toIso(f.due) }
  try { await api('assignments', { method: 'POST', body }); toast('Assignment saved'); asgEdit.value = null; loadAssignments(f.from); if (f.weekId !== f.from) loadAssignments(f.weekId) }
  catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
async function removeAssignment(a: any, weekId: string) {
  if (!confirm(`Remove "${a.title}"?\n\nThis cannot be undone.`)) return
  busy.value = `ae-${a.id}`
  const send = (confirmed?: boolean) => api('assignments', { method: 'POST', body: { action: 'delete', id: a.id, confirm: confirmed || undefined } })
  try { await send(); toast('Assignment removed'); loadAssignments(weekId) }
  catch (e: any) {
    if (/handed something in/.test(e.message) && confirm(`${e.message}\n\nRemove it anyway?`)) { try { await send(true); toast('Assignment removed'); loadAssignments(weekId) } catch (e2: any) { toast(e2.message) } }
    else if (!/handed something in/.test(e.message)) toast(e.message)
  } finally { busy.value = '' }
}
// TODO: prep resources per week (suggest / add / move / remove), starter Club lessons button, the video lesson builder,
// RSVP roster and check-in QR per session, submissions list per assignment, and uploading a document to an assignment.
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Weekly plan & sessions" lede="A cohort's curriculum, week by week. Add session details (date, place, meeting link) and assignments, and keep private notes on how each week went." />
    <AdminScope />

    <p v-if="!cohortId" class="card p-8 text-center text-sm text-ink/55">Pick a cohort above first.</p>
    <template v-else>
      <details class="card mb-4 p-5">
        <summary class="cursor-pointer font-semibold">+ Add a week</summary>
        <form class="mt-4 grid gap-3 md:grid-cols-[160px_1fr_180px_auto] md:items-end" @submit.prevent="addWeek">
          <label class="fld">Week number <small class="font-normal text-ink/45">(blank = next)</small><input v-model="add.number" type="number" min="1" max="99" placeholder="e.g. 13"></label>
          <label class="fld">Title<input v-model="add.title" maxlength="200" required placeholder="e.g. Customer discovery"></label>
          <label class="fld">Type<select v-model="add.format"><option v-for="(l, k) in FORMAT" :key="k" :value="k">{{ l }}</option></select></label>
          <button class="btn btn-sm btn-ink" :disabled="busy === 'add'">Add week</button>
        </form>
      </details>

      <HubState skeleton="list" :status="status" :error="error" :rows="5" :empty="!weeks.length" empty-text="This cohort has no weeks yet." @retry="load">
        <div class="grid gap-3">
          <article v-for="w in weeks" :key="w.id" class="card p-0">
            <button class="flex w-full flex-wrap items-center gap-3 p-5 text-left" :aria-expanded="open === w.id" @click="toggle(w)">
              <span class="min-w-0 flex-1 font-semibold">{{ weekLabel(w) }} · {{ w.title }}</span>
              <span v-if="notes[w.id]?.last.trim()" class="chip bg-sand">notes</span>
              <span class="chip">{{ FORMAT[w.format] ?? w.format }}</span>
              <HubIcon name="chevron" :size="14" class="transition" :class="open === w.id && 'rotate-180'" />
            </button>

            <div v-if="open === w.id" class="grid gap-6 border-t border-ink/[.06] p-5">
              <!-- notes -->
              <section class="rounded-2xl bg-paper p-4">
                <p class="font-semibold">Notes for this week <span class="text-xs font-normal text-ink/50">Private: only the team can see this. Saves by itself.</span></p>
                <p v-if="notesOff" class="mt-2 text-sm text-ink/55">{{ notesOff }}</p>
                <template v-else-if="notes[w.id]">
                  <textarea v-model="notes[w.id]!.body" class="field mt-2" rows="6" placeholder="Who pitched and how it went, what the speaker said, what went wrong, who was missing, follow-ups..." @input="typed(w.id)" @blur="saveNote(w.id)" />
                  <div class="mt-2 flex items-center gap-3"><button class="btn btn-sm btn-line" @click="insertTemplate(w.id)">Insert a template</button><span class="text-xs text-ink/50">{{ notes[w.id]!.state }}</span></div>
                </template>
              </section>

              <!-- edit week -->
              <details v-if="edit[w.id]">
                <summary class="cursor-pointer text-sm font-medium">Edit this week (number, name, type) or remove it</summary>
                <form class="mt-3 grid gap-3 md:grid-cols-[120px_1fr_180px_auto_auto] md:items-end" @submit.prevent="saveWeek(w)">
                  <label class="fld">Number<input v-model="edit[w.id]!.number" type="number" min="1" max="99" required></label>
                  <label class="fld">Title<input v-model="edit[w.id]!.title" maxlength="200" required></label>
                  <label class="fld">Type<select v-model="edit[w.id]!.format"><option v-for="(l, k) in FORMAT" :key="k" :value="k">{{ l }}</option></select></label>
                  <button class="btn btn-sm btn-ink" :disabled="busy === `w-${w.id}`">Save week</button>
                  <button type="button" class="btn btn-sm btn-line text-red-700" :disabled="busy === `w-${w.id}`" @click="removeWeek(w)">Remove week</button>
                </form>
              </details>

              <!-- sessions -->
              <section>
                <p class="lbl mb-2">Sessions</p>
                <p v-if="typeof sessions[w.id] === 'string'" class="text-sm text-red-700">{{ sessions[w.id] }}</p>
                <p v-else-if="!sessions[w.id]" class="text-sm text-ink/50">Loading sessions…</p>
                <p v-else-if="!sessions[w.id]!.length" class="text-sm text-ink/50">No sessions scheduled yet.</p>
                <div v-for="s in (Array.isArray(sessions[w.id]) ? sessions[w.id] as any[] : [])" :key="s.id" class="border-b border-ink/[.06] py-3 last:border-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <div class="min-w-0 flex-1"><p class="font-medium">{{ s.title }}</p><p class="text-xs text-ink/55">{{ lagos(s.starts_at) }}<template v-if="s.location"> · {{ s.location }}</template> · <b>{{ s.scope === 'network' ? 'Open to everyone' : 'Cohort only' }}</b></p></div>
                    <a v-if="s.meeting_link" :href="s.meeting_link" target="_blank" rel="noopener" class="btn btn-sm btn-line">Join link ↗</a>
                    <button class="btn btn-sm btn-line" @click="editSession(s, w.id)">Edit</button>
                    <button class="btn btn-sm btn-line text-red-700" :disabled="busy === `se-${s.id}`" @click="removeSession(s, w.id)">Remove</button>
                  </div>
                  <form v-if="sesEdit?.id === s.id" class="mt-3 grid gap-3 rounded-2xl bg-paper p-4 md:grid-cols-2" @submit.prevent="saveSession">
                    <label class="fld">Title<input v-model="sesEdit.title" maxlength="200" required></label>
                    <label class="fld">Week<select v-model="sesEdit.weekId"><option v-for="x in weeks" :key="x.id" :value="x.id">{{ weekLabel(x) }} · {{ x.title.slice(0, 40) }}</option></select></label>
                    <label class="fld">Starts (Lagos time)<input v-model="sesEdit.starts" type="datetime-local" required></label>
                    <label class="fld">Ends (Lagos time, optional)<input v-model="sesEdit.ends" type="datetime-local"></label>
                    <label class="fld">Location<input v-model="sesEdit.location" maxlength="200"></label>
                    <label class="fld">Meeting link<input v-model="sesEdit.link" type="url" maxlength="500" placeholder="https://"></label>
                    <label class="fld">Who can see it<select v-model="sesEdit.scope"><option value="network">Open to everyone</option><option value="chapter">Cohort only</option></select></label>
                    <label class="fld">Recording link<input v-model="sesEdit.rec" type="url" maxlength="500" placeholder="https://"></label>
                    <div class="flex gap-2 md:col-span-2"><button class="btn btn-sm btn-ink" :disabled="busy === `se-${s.id}`">Save changes</button><button type="button" class="btn btn-sm btn-line" @click="sesEdit = null">Cancel</button></div>
                  </form>
                </div>
                <form class="mt-3 grid gap-3 md:grid-cols-3 md:items-end" @submit.prevent="addSession(w.id)">
                  <label class="fld">Title<input v-model="ns(w.id).title" required :placeholder="w.title"></label>
                  <label class="fld">Starts (Lagos time)<input v-model="ns(w.id).starts" type="datetime-local" required></label>
                  <label class="fld">Location <small class="font-normal text-ink/45">(optional)</small><input v-model="ns(w.id).location" placeholder="In person / Online"></label>
                  <label class="fld">Meeting link <small class="font-normal text-ink/45">(optional)</small><input v-model="ns(w.id).link" type="url" placeholder="https://"></label>
                  <label class="fld">Who can see it<select v-model="ns(w.id).scope"><option value="">Automatic (webinars open to all, masterclasses cohort only)</option><option value="network">Open to everyone</option><option value="chapter">Cohort only</option></select></label>
                  <button class="btn btn-sm btn-ink w-fit" :disabled="busy === `s-${w.id}`">Add session</button>
                </form>
              </section>

              <!-- assignments -->
              <section>
                <p class="lbl mb-2">Assignments</p>
                <p v-if="typeof assignments[w.id] === 'string'" class="text-sm text-red-700">{{ assignments[w.id] }}</p>
                <p v-else-if="!assignments[w.id]" class="text-sm text-ink/50">Loading assignments…</p>
                <p v-else-if="!assignments[w.id]!.length" class="text-sm text-ink/50">No assignments posted yet.</p>
                <div v-for="a in (Array.isArray(assignments[w.id]) ? assignments[w.id] as any[] : [])" :key="a.id" class="border-b border-ink/[.06] py-3 last:border-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <div class="min-w-0 flex-1">
                      <p class="font-medium">{{ a.title }} <span v-if="a.kind === 'lesson'" class="chip bg-sky">Video lesson</span></p>
                      <p v-if="a.kind === 'lesson'" class="text-xs text-ink/55">{{ (a.questions || []).length }} question{{ (a.questions || []).length === 1 ? '' : 's' }}<template v-if="a.watch_minutes"> · {{ a.watch_minutes }} min video</template><template v-if="a.opens_at"> · opens {{ fmtWhen(a.opens_at) }}</template><template v-if="a.due_at"> · due {{ fmtWhen(a.due_at) }}</template></p>
                      <p v-if="a.brief" class="line-clamp-2 text-xs text-ink/55">{{ a.brief }}</p>
                    </div>
                    <button class="btn btn-sm btn-line" @click="editAssignment(a, w.id)">Edit</button>
                    <button class="btn btn-sm btn-line text-red-700" :disabled="busy === `ae-${a.id}`" @click="removeAssignment(a, w.id)">Remove</button>
                  </div>
                  <form v-if="asgEdit?.id === a.id" class="mt-3 grid gap-3 rounded-2xl bg-paper p-4 md:grid-cols-2" @submit.prevent="saveAssignment">
                    <label class="fld md:col-span-2">Title<input v-model="asgEdit.title" maxlength="250" required></label>
                    <label class="fld md:col-span-2">Brief (what students should do)<textarea v-model="asgEdit.brief" rows="6" maxlength="8000" /></label>
                    <label class="fld">Pitch section<input v-model="asgEdit.section" maxlength="100" placeholder="e.g. Problem"></label>
                    <label class="fld">Template or document link<input v-model="asgEdit.template" type="url" maxlength="500" placeholder="https://"></label>
                    <label class="fld">Week<select v-model="asgEdit.weekId"><option v-for="x in weeks" :key="x.id" :value="x.id">{{ weekLabel(x) }} · {{ x.title.slice(0, 40) }}</option></select></label>
                    <template v-if="asgEdit.lesson">
                      <label class="fld">Opens (Lagos time)<input v-model="asgEdit.opens" type="datetime-local"></label>
                      <label class="fld">Due (Lagos time)<input v-model="asgEdit.due" type="datetime-local"></label>
                    </template>
                    <div class="flex gap-2 md:col-span-2"><button class="btn btn-sm btn-ink" :disabled="busy === `ae-${a.id}`">Save changes</button><button type="button" class="btn btn-sm btn-line" @click="asgEdit = null">Cancel</button></div>
                  </form>
                </div>
                <form class="mt-3 grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end" @submit.prevent="addAssignment(w.id)">
                  <label class="fld">Title<input v-model="na(w.id).title" required placeholder="e.g. Team and co-builder status note"></label>
                  <label class="fld">Brief <small class="font-normal text-ink/45">(optional)</small><input v-model="na(w.id).brief" placeholder="What students should turn in"></label>
                  <button class="btn btn-sm btn-ink" :disabled="busy === `a-${w.id}`">Add assignment</button>
                </form>
              </section>
            </div>
          </article>
        </div>
      </HubState>
    </template>
  </div>
</template>
