<script setup lang="ts">
// Admin: a cohort's weekly plan. Weeks, private notes, prep resources, sessions (RSVPs, check-in QR) and assignments (video lessons, submissions).
const toast = useToast()
const { cohortId, cohort } = useAdminScope()
const { token } = useAuth()
// The QR library the classic admin uses; it puts a global `qrcode` function on the page.
useHead({ script: [{ src: '/admin-classic/qrcode.js', defer: true }] })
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
  loadPrep()
}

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
  open.value = w.id; prepPick[w.id] ??= ''; edit[w.id] = { number: w.week_number, title: w.title, format: w.format }; loadSessions(w.id); loadAssignments(w.id)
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
const newSes = reactive<Record<string, any>>({}); const ns = (id: string) => (newSes[id] ??= { title: '', starts: '', location: '', link: '', scope: '', reg: '' })
async function addSession(weekId: string) {
  const f = ns(weekId); busy.value = `s-${weekId}`
  try { await api('sessions', { method: 'POST', body: { weekId, title: f.title, startsAt: toIso(f.starts), location: f.location || null, meetingLink: f.link || null, scope: f.scope || undefined, registrationUrl: f.reg || undefined } }); toast('Session added'); newSes[weekId] = null; ns(weekId); loadSessions(weekId) }
  catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
const sesEdit = ref<any>(null)
const editSession = (s: any, weekId: string) => { sesEdit.value = sesEdit.value?.id === s.id ? null : { id: s.id, from: weekId, title: s.title, weekId, starts: toInput(s.starts_at), ends: toInput(s.ends_at), location: s.location || '', link: s.meeting_link || '', scope: s.scope === 'network' ? 'network' : 'chapter', rec: s.recording_url || '', reg: s.registration_url || '', origReg: s.registration_url || '' } }
async function saveSession() {
  const f = sesEdit.value; busy.value = `se-${f.id}`
  try {
    await api('sessions', { method: 'POST', body: { action: 'update', id: f.id, title: f.title, startsAt: toIso(f.starts), endsAt: toIso(f.ends), location: f.location, meetingLink: f.link, recordingUrl: f.rec, ...(f.reg !== (f.origReg ?? '') ? { registrationUrl: f.reg } : {}), weekId: f.weekId, scope: f.scope } })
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
async function addAssignment(weekId: string, ev?: Event) {
  const f = na(weekId); busy.value = `a-${weekId}`
  try {
    const templateUrl = await uploadDocument(files[`a-${weekId}`])
    await api('assignments', { method: 'POST', body: { weekId, title: f.title, brief: f.brief || null, templateUrl: templateUrl || undefined } })
    toast('Assignment added'); newAsg[weekId] = null; na(weekId); clearFiles(ev, `a-${weekId}`); loadAssignments(weekId)
  } catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
const asgEdit = ref<any>(null)
const editAssignment = (a: any, weekId: string) => { asgEdit.value = asgEdit.value?.id === a.id ? null : { id: a.id, from: weekId, lesson: a.kind === 'lesson', title: a.title, brief: a.brief || '', section: a.pitch_section || '', template: a.template_url || '', weekId, opens: toInput(a.opens_at), due: toInput(a.due_at) } }
async function saveAssignment() {
  const f = asgEdit.value; busy.value = `ae-${f.id}`
  const body: any = { action: 'update', id: f.id, title: f.title, brief: f.brief, pitchSection: f.section, templateUrl: f.template, weekId: f.weekId }
  if (f.lesson) { body.opensAt = toIso(f.opens); body.dueAt = toIso(f.due) }
  try { const up = await uploadDocument(files[`ae-${f.id}`]); if (up) { body.templateUrl = up; files[`ae-${f.id}`] = null } } catch (e: any) { toast(e.message); busy.value = ''; return }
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
// ---- documents attached to assignments (PDF, Word, Excel or PowerPoint, up to 3MB) ----
const files: Record<string, File | null | undefined> = {}
const pickFile = (key: string, e: Event) => { files[key] = (e.target as HTMLInputElement).files?.[0] ?? null }
function clearFiles(ev: Event | undefined, key: string) {
  files[key] = null; const form = ev?.target as HTMLFormElement | undefined
  form?.querySelectorAll<HTMLInputElement>('input[type=file]').forEach((i) => { i.value = '' })
}
async function uploadDocument(file?: File | null): Promise<string | null> {
  if (!file) return null
  if (file.size > 3 * 1024 * 1024) throw new Error('That file is over 3MB. Please use a smaller file, or paste a link instead.')
  const dataBase64 = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = no; r.readAsDataURL(file) })
  try { return (await $fetch<any>('/api/upload', { method: 'POST', body: { kind: 'document', filename: file.name, contentType: file.type, dataBase64 }, headers: { Authorization: `Bearer ${token.value}` } })).url }
  catch (e: any) { throw new Error(e?.data?.error || 'Could not upload that document.') }
}

// ---- starter Club lessons (club cohorts only) ----
const isClub = computed(() => cohort.value?.kind === 'club_track'); const seedMsg = ref('')
async function seedClub() {
  busy.value = 'seed'; seedMsg.value = ''
  try {
    const r = await api('assignments', { method: 'POST', body: { action: 'seed-club-class', cohortId: cohortId.value } })
    const n = (k: number, w: string) => `${k} ${w}${k === 1 ? '' : 's'}`
    const parts = [r.added ? `added ${n(r.added, 'lesson')}` : '', r.moved ? `moved ${n(r.moved, 'lesson')} to their new module` : '', r.movedOwn ? `moved ${n(r.movedOwn, 'of your own item')} with their topic` : '', r.tasksAdded ? `added ${n(r.tasksAdded, 'suggested assignment')}` : ''].filter(Boolean)
    const list = parts.length ? ` ${parts.join(', ').replace(/^./, c => c.toUpperCase())}.` : ' Everything was already in place.'
    seedMsg.value = (r.reorganised ? 'Reorganised into the 9 modules.' : 'Done.') + list
      + (r.aboutKept?.length ? ` Your own "About this module" text was kept in module ${r.aboutKept.join(', ')}: check it still fits.` : '')
    await load(); if (open.value) loadAssignments(open.value)
  } catch (e: any) { seedMsg.value = ''; toast(e.message) } finally { busy.value = '' }
}

// ---- give everyone extra time: a new deadline for every assignment in a range of weeks ----
const grace = reactive({ from: 1, to: 4, due: Date.now() < Date.parse('2026-12-27T22:59:00Z') ? '2026-12-27T23:59' : '', msg: '' })   // pre-filled for the Christmas grace period
async function extendDeadlines() {
  if (!grace.due) { grace.msg = 'Pick the new deadline first.'; return }
  if (!confirm(`Give everyone until ${fmtWhen(toIso(grace.due)!)} for everything in weeks ${grace.from} to ${grace.to}?`)) return
  busy.value = 'grace'; grace.msg = ''
  try {
    const r = await api('assignments', { method: 'POST', body: { action: 'extend-deadlines', cohortId: cohortId.value, fromWeek: grace.from, toWeek: grace.to, dueAt: toIso(grace.due) } })
    grace.msg = r.changed ? `Done. ${r.changed} assignment${r.changed === 1 ? '' : 's'} now due ${fmtWhen(toIso(grace.due)!)}. Members can hand in now.` : 'Nothing to change: everything in those weeks is already due on or after that date.'
    await load(); if (open.value) loadAssignments(open.value)
  } catch (e: any) { grace.msg = ''; toast(e.message) } finally { busy.value = '' }
}

// ---- prep resources from the library, per week ----
const PREP_TYPE: Record<string, string> = { recording: 'Video', slide: 'Slides', book: 'Book', article: 'Article', guide: 'Guide', template: 'Template' }
const prep = ref<{ rows: any[]; library: any[] } | null>(null); const prepErr = ref(''); const suggesting = ref(false)
const ticks = reactive<Record<string, string[]>>({}); const prepPick = reactive<Record<string, string>>({})
async function loadPrep() {
  if (!cohortId.value) return
  try { const r = await api('weeks', { query: { suggest: 1, cohortId: cohortId.value } }); prep.value = { rows: r.data ?? [], library: r.library ?? [] }; prepErr.value = '' }
  catch (e: any) { prepErr.value = e.message }
}
const prepRow = (weekId: string) => prep.value?.rows.find(r => r.weekId === weekId)
const wl = (n: number) => n === 99 ? 'Final week' : `Week ${n}`
// The drop-down follows the plan: this week's matches first, then Week 1, Week 2... in order, then everything else A to Z.
function prepGroups(row: any) {
  const have = new Set(row.attached.map((a: any) => a.id)); const free = (prep.value?.library ?? []).filter(r => !have.has(r.id))
  const g = (n: number, label: string) => ({ label, items: free.filter(r => r.week === n) })
  return [g(row.weekNumber, `Fits this week: ${wl(row.weekNumber)} · ${row.title}`), ...prep.value!.rows.filter(w => w.weekNumber !== row.weekNumber).map(w => g(w.weekNumber, `${wl(w.weekNumber)} · ${w.title}`)),
    { label: 'Everything else (A to Z)', items: free.filter(r => r.week === null) }].filter(x => x.items.length)
}
async function prepAction(body: any, key: string) {
  busy.value = key
  try { await api('weeks', { method: 'POST', body }); await loadPrep() } catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
async function prepAdd(weekId: string) { const id = prepPick[weekId]; if (!id) return; await prepAction({ action: 'add-resources', weekId, resourceIds: [id] }, `p-${weekId}`); prepPick[weekId] = '' }
function suggest() {
  if (!prep.value) return; suggesting.value = true
  for (const r of prep.value.rows) ticks[r.weekId] = r.picks.slice(0, 3).map((p: any) => p.id) // tick the best three per week
  const found = prep.value.rows.filter(r => r.picks.length).length
  toast(found ? `Found matches for ${found} of ${prep.value.rows.length} weeks. Open a week to review, untick what you do not want, then save.` : 'No close matches found. Add resources to the library, or add them by hand in each week.')
}
const tickCount = computed(() => Object.values(ticks).reduce((n, a) => n + a.length, 0))
async function saveTicks() {
  busy.value = 'ticks'; let saved = 0
  try {
    for (const r of prep.value?.rows ?? []) { const ids = ticks[r.weekId] ?? []; if (!ids.length) continue; await api('weeks', { method: 'POST', body: { action: 'add-resources', weekId: r.weekId, resourceIds: ids } }); saved += ids.length; ticks[r.weekId] = [] }
    suggesting.value = false; toast(`Saved ${saved} resource${saved === 1 ? '' : 's'}. Members see them under each week's prep material.`)
  } catch (e: any) { toast(e.message) } finally { busy.value = ''; loadPrep() }
}

// ---- RSVPs and the live check-in QR, per session ----
const roster = reactive<Record<string, any[] | string | null>>({})
async function toggleRoster(id: string) {
  if (id in roster) { delete roster[id]; return }
  roster[id] = null
  try { roster[id] = (await api('rsvps', { query: { sessionId: id } })).data ?? [] } catch (e: any) { roster[id] = e.message }
}
// QR codes are drawn here in the browser. The code inside changes every 90 seconds, so it only works scanned from the screen.
function qrSvg(text: string) { const qrcode = (window as any).qrcode; if (typeof qrcode !== 'function') return ''; const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 8, margin: 2, scalable: true }) as string }
const qr = reactive<Record<string, { svg: string; code: string; err: string; att: any[] | string | null; t?: any }>>({})
const qrFull = ref<{ id: string; title: string } | null>(null)
async function tickQr(id: string) {
  if (!qr[id]) return
  try {
    const d = (await api('attendance', { query: { sessionId: id, code: 1 } })).data; const q = qr[id]; if (!q) return
    q.svg = qrSvg(`${location.origin}/?checkin=${encodeURIComponent(id)}&k=${encodeURIComponent(d.code)}`); q.code = d.code; q.err = ''
    q.t = setTimeout(() => tickQr(id), Math.max(5000, Math.min((d.refreshInMs ?? 60000) - 5000, 60000)))
  } catch (e: any) { const q = qr[id]; if (!q) return; q.err = e.message; q.t = setTimeout(() => tickQr(id), 15000) }
}
async function toggleQr(id: string) {
  if (qr[id]) { clearTimeout(qr[id]!.t); delete qr[id]; if (qrFull.value?.id === id) qrFull.value = null; return }
  qr[id] = { svg: '', code: '', err: '', att: null }; tickQr(id)
  try { const att = (await api('attendance', { query: { sessionId: id } })).data ?? []; if (qr[id]) qr[id]!.att = att } catch (e: any) { if (qr[id]) qr[id]!.att = e.message }
}
const escFull = (e: KeyboardEvent) => { if (e.key === 'Escape') qrFull.value = null }
onMounted(() => addEventListener('keydown', escFull))
onBeforeUnmount(() => { removeEventListener('keydown', escFull); Object.values(qr).forEach(q => clearTimeout(q.t)) })

// ---- submissions per assignment ----
const subs = reactive<Record<string, any[] | string | null>>({})
async function toggleSubs(id: string) {
  if (id in subs) { delete subs[id]; return }
  subs[id] = null
  try { subs[id] = (await api('submissions', { query: { assignmentId: id } })).data ?? [] } catch (e: any) { subs[id] = e.message }
}

// ---- video lesson builder ----
const STAGES: Record<string, string> = { ideation: '1. Ideation', problem: '2. Problem', solution: '3. Solution', validation: '4. Validation', market: '5. Market and basics', pitching: '6. Pitching and storytelling' }
const lessons = reactive<Record<string, any>>({}); const lessonOpen = reactive<Record<string, boolean>>({})
const lessonOf = (id: string) => (lessons[id] ??= { title: '', video: '', brief: '', opens: '', due: '', watch: '', stage: '', words: 60, pass: 60, auto: true, questions: [] as any[], paste: '', showPaste: false, msg: '' })
const optList = (q: any) => String(q.opts || '').split('\n').map((x: string) => x.trim()).filter(Boolean)
const addQ = (l: any, type: string, fill: any = {}) => l.questions.push({ type, text: '', opts: '', correct: '', why: '', min: 8, ...fill })
const addFilled = (l: any, q: any) => q.type === 'choice' ? addQ(l, 'choice', { text: q.text, opts: q.options.join('\n'), correct: String(q.correct), why: q.explain || '' }) : addQ(l, 'written', { text: q.text, min: q.minWords || 10 })
const STD = ['In your own words, what is the main idea of this video?', 'Give one example, story or point from the video that stood out to you. Why did it stand out?', 'How could you use this on a problem or idea you care about? Be specific.']
// Pasted text into questions. Blocks are split by a blank line; the first line is the question; A) B) C) lines are the choices;
// a * in front (or an "Answer: B" line) marks the right one; a "Why:" line explains it; no choices = a written question.
function parseQuestionBank(text: string) {
  const questions: any[] = [], errors: string[] = []
  String(text || '').replace(/\r/g, '').split(/\n\s*\n/).map(b => b.trim()).filter(Boolean).forEach((block) => {
    const lines = block.split('\n').map(l => l.trim()).filter(Boolean)
    let q = (lines.shift() ?? '').replace(/^(?:q(?:uestion)?\s*\d*\s*[:.)-]|\d+\s*[.)])\s*/i, '').trim()
    const options: string[] = []; let correct = -1, answer = null as number | null, explain = ''
    lines.forEach((l) => {
      const wm = l.match(/^(?:why|explanation|because)\s*[:-]\s*(.+)$/i); if (wm) { explain = wm[1]!.trim(); return }
      const am = l.match(/^answer\s*[:-]\s*\(?([A-F])\)?/i); if (am) { answer = am[1]!.toUpperCase().charCodeAt(0) - 65; return }
      const om = l.match(/^(\*?)\s*\(?([A-F])[.)]\s*(.+)$/i)
      if (om) { const marked = om[1] === '*' || /\(correct\)\s*$/i.test(om[3]!); options.push(om[3]!.replace(/\s*\(correct\)\s*$/i, '').trim()); if (marked) correct = options.length - 1 }
      else if (!options.length) q += ' ' + l
    })
    if (correct < 0 && answer !== null) correct = answer
    if (!q) return
    if (!options.length) questions.push({ type: 'written', text: q, minWords: 10 })
    else if (options.length >= 2 && options.length <= 6 && correct >= 0 && correct < options.length) questions.push({ type: 'choice', text: q, options, correct, explain })
    else errors.push(q.slice(0, 40))
  })
  return { questions, errors }
}
function pasteBank(l: any) {
  const { questions, errors } = parseQuestionBank(l.paste); questions.forEach(q => addFilled(l, q))
  l.msg = `${questions.length} question${questions.length === 1 ? '' : 's'} added${errors.length ? `. ${errors.length} skipped because they had no marked correct answer or fewer than 2 options: ${errors.join(' | ')}` : '. Check them below, then add the lesson.'}`
  if (questions.length) l.paste = ''
}
const AI_PROMPT = `Write 6 questions to check that a student really watched and understood the video below. Use EXACTLY this format, with a blank line between questions:

Q: the question
A) option
*B) the correct option (put a * in front of it)
C) option
D) option
Why: one short sentence explaining why B is right

Rules:
- 5 multiple-choice questions with 4 options each, and exactly one correct option marked with *.
- Make the wrong options believable, not silly.
- Add a line starting with Why: after each multiple-choice question, explaining in one short sentence why the correct option is right.
- Only ask about things said in the video, so someone who did not watch it would struggle.
- Then 1 written question with no options, asking the student to apply the main idea to a startup idea of their own.
- No introduction and no explanation, only the questions.

Video transcript (or title and link):
`
async function copyPrompt(l: any) {
  try { await navigator.clipboard.writeText(AI_PROMPT); l.msg = 'Copied. Paste it into any AI chat, add the video transcript (or the title and link) at the end, then paste the answer into the box above.' }
  catch { window.prompt('Copy this prompt', AI_PROMPT) }
}
// Quick start: library videos (YouTube, Vimeo or Google Drive links), loaded the first time the picker is used.
const libVids = ref<any[] | null>(null)
async function loadLibVids() { if (libVids.value) return; try { libVids.value = ((await api('resources')).data ?? []).filter((r: any) => /youtu|vimeo|drive\.google/i.test(r.file_url || '')) } catch { libVids.value = null } }
function pickVid(l: any, e: Event) {
  const r = libVids.value?.find(x => x.file_url === (e.target as HTMLSelectElement).value); if (!r) return
  l.title = r.title; l.video = r.file_url; if (r.description) l.brief = String(r.description).slice(0, 140)
}
async function addLesson(weekId: string) {
  const l = lessonOf(weekId); busy.value = `l-${weekId}`
  const questions = l.questions.map((q: any) => q.type === 'choice'
    ? { type: 'choice', text: q.text, options: optList(q), correct: Number(q.correct), explain: (q.why || '').trim() }
    : { type: 'written', text: q.text, minWords: Number(q.min) || 8 })
  try {
    await api('assignments', { method: 'POST', body: { weekId, kind: 'lesson', title: l.title, brief: l.brief || null, videoUrl: l.video, opensAt: toIso(l.opens), dueAt: toIso(l.due),
      watchMinutes: l.watch || null, pathStage: l.stage || null, minWords: l.words, passMark: l.pass, autoMark: l.auto, questions } })
    toast('Lesson added'); delete lessons[weekId]; lessonOpen[weekId] = false; loadAssignments(weekId)
  } catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
// Last, so everything above exists before the first load.
watch(cohortId, () => { weeks.value = []; open.value = ''; prep.value = null; suggesting.value = false; seedMsg.value = ''; load() }, { immediate: true })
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

      <section v-if="isClub" class="card mb-4 p-5">
        <p class="font-semibold">Set up the Club class (9 modules)</p>
        <p class="mt-1 text-sm text-ink/60">Lays the class out as 9 modules with 3 video lessons each, from "What is a startup" to "Pitching and fundraising". Each lesson has a class test, a written question and a summary. Modules with no "About this module" text get one, and modules with no assignment get a suggested one. A class set up the old way (Module 1 "Ideation") is reorganised: lessons move to their new module and your own assignments move with their topic. Nothing is deleted, and members keep their hand-ins, marks and points. The questions are drafts: skim them. Safe to click again.</p>
        <div class="mt-3 flex flex-wrap items-center gap-3"><button class="btn btn-sm btn-ink" :disabled="busy === 'seed'" @click="seedClub">Set up the 9 modules</button><span v-if="seedMsg" class="text-sm text-emerald-700">{{ seedMsg }}</span></div>
      </section>

      <section class="card mb-4 p-5">
        <p class="font-semibold">Give everyone extra time</p>
        <p class="mt-1 text-sm text-ink/60">Moves the deadline of every assignment in these weeks to a new date, so members can hand in what is still pending (for example a holiday grace period). Anything handed in by the new deadline counts as on time, including work already handed in late. Deadlines are only ever moved later, never earlier.</p>
        <div class="mt-3 flex flex-wrap items-end gap-3">
          <label class="fld w-24">From week<input v-model.number="grace.from" type="number" min="1" max="99"></label>
          <label class="fld w-24">To week<input v-model.number="grace.to" type="number" min="1" max="99"></label>
          <label class="fld">New deadline (Lagos time)<input v-model="grace.due" type="datetime-local"></label>
          <button class="btn btn-sm btn-ink" :disabled="busy === 'grace'" @click="extendDeadlines">Give extra time</button>
        </div>
        <p v-if="grace.msg" class="mt-2 text-sm text-emerald-700">{{ grace.msg }}</p>
      </section>

      <section class="card mb-4 p-5">
        <p class="font-semibold">Prep resources</p>
        <p class="mt-1 text-sm text-ink/60">Attach videos and readings from the Resources library to each week; members see them under the week's prep material. <b>Suggest</b> picks the best matches for every week from its title: open a week, untick what you do not want, then save. You can also add, reorder or remove them by hand inside each week.</p>
        <div class="mt-3 flex flex-wrap items-center gap-3">
          <button class="btn btn-sm btn-ink" :disabled="!prep" @click="suggest">Suggest for every week</button>
          <button v-if="suggesting" class="btn btn-sm btn-brand" :disabled="!tickCount || busy === 'ticks'" @click="saveTicks">Save {{ tickCount }} ticked suggestion{{ tickCount === 1 ? '' : 's' }}</button>
          <span class="text-xs" :class="prepErr ? 'text-red-700' : 'text-ink/50'">{{ prepErr || (prep ? (prep.library.length ? `${prep.library.length} resources in the library.` : 'The Resources library is empty. Add resources first.') : 'Loading the library…') }}</span>
        </div>
      </section>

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

              <!-- prep resources -->
              <section>
                <p class="lbl mb-2">Prep resources</p>
                <p v-if="prepErr" class="text-sm text-ink/55">{{ prepErr }}</p>
                <p v-else-if="!prepRow(w.id)" class="text-sm text-ink/50">Loading…</p>
                <template v-else>
                  <p v-if="!prepRow(w.id).attached.length" class="text-sm text-ink/50">Nothing attached yet.</p>
                  <div v-for="(r, i) in prepRow(w.id).attached" :key="r.id" class="flex flex-wrap items-center gap-2 border-b border-ink/[.06] py-2 last:border-0">
                    <span class="chip">{{ PREP_TYPE[r.type] ?? 'File' }}</span><span class="min-w-0 flex-1 text-sm">{{ r.title }}</span>
                    <button class="btn btn-sm btn-line" aria-label="Move up" :disabled="!i || busy === `p-${w.id}`" @click="prepAction({ action: 'move-resource', weekId: w.id, resourceId: r.id, direction: 'up' }, `p-${w.id}`)">▲</button>
                    <button class="btn btn-sm btn-line" aria-label="Move down" :disabled="i === prepRow(w.id).attached.length - 1 || busy === `p-${w.id}`" @click="prepAction({ action: 'move-resource', weekId: w.id, resourceId: r.id, direction: 'down' }, `p-${w.id}`)">▼</button>
                    <button class="btn btn-sm btn-line text-red-700" :disabled="busy === `p-${w.id}`" @click="prepAction({ action: 'remove-resource', weekId: w.id, resourceId: r.id }, `p-${w.id}`)">Remove</button>
                  </div>
                  <div v-if="suggesting" class="mt-3 rounded-2xl bg-paper p-4">
                    <template v-if="prepRow(w.id).picks.length">
                      <p class="mb-2 text-sm font-medium">Suggested for “{{ w.title }}”</p>
                      <label v-for="pk in prepRow(w.id).picks" :key="pk.id" class="flex items-center gap-2 py-1 text-sm"><input v-model="ticks[w.id]" type="checkbox" :value="pk.id"><span class="chip">{{ PREP_TYPE[pk.type] ?? 'File' }}</span>{{ pk.title }}</label>
                    </template>
                    <p v-else class="text-sm text-ink/55">No close match in the library for this week. Add one by hand below.</p>
                  </div>
                  <div class="mt-3 flex flex-wrap gap-2">
                    <select v-model="prepPick[w.id]" class="field min-w-0 flex-1"><option value="">Add one from the library…</option>
                      <optgroup v-for="g in prepGroups(prepRow(w.id))" :key="g.label" :label="g.label"><option v-for="r in g.items" :key="r.id" :value="r.id">{{ r.title }} ({{ PREP_TYPE[r.type] ?? r.type ?? 'file' }})</option></optgroup>
                    </select>
                    <button class="btn btn-sm btn-ink" :disabled="!prepPick[w.id] || busy === `p-${w.id}`" @click="prepAdd(w.id)">Add</button>
                  </div>
                </template>
              </section>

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
                    <a v-if="s.registration_url" :href="s.registration_url" target="_blank" rel="noopener" class="btn btn-sm btn-line">Luma ↗</a>
                    <a v-if="s.recording_url" :href="s.recording_url" target="_blank" rel="noopener" class="btn btn-sm btn-line">Recording ↗</a>
                    <button class="btn btn-sm btn-line" @click="toggleRoster(s.id)">RSVPs</button>
                    <button class="btn btn-sm btn-line" @click="toggleQr(s.id)">Check-in QR</button>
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
                    <label class="fld">Registration link (Luma) <small class="font-normal text-ink/45">(optional)</small><input v-model="sesEdit.reg" type="url" maxlength="500" placeholder="https://lu.ma/..."></label>
                    <div class="flex gap-2 md:col-span-2"><button class="btn btn-sm btn-ink" :disabled="busy === `se-${s.id}`">Save changes</button><button type="button" class="btn btn-sm btn-line" @click="sesEdit = null">Cancel</button></div>
                  </form>
                  <p v-if="s.id in roster" class="mt-2 text-sm text-ink/70">
                    <template v-if="roster[s.id] === null">Loading RSVPs…</template>
                    <span v-else-if="typeof roster[s.id] === 'string'" class="text-red-700">{{ roster[s.id] }}</span>
                    <template v-else-if="!(roster[s.id] as any[]).length">No one has RSVP’d yet.</template>
                    <template v-else><b>{{ (roster[s.id] as any[]).length }} going:</b> {{ (roster[s.id] as any[]).map((u: any) => fullName(u)).join(', ') }}</template>
                  </p>
                  <div v-if="qr[s.id]" class="mt-3 flex flex-wrap items-center gap-4 rounded-2xl bg-paper p-4">
                    <div class="size-40 shrink-0 rounded-xl border border-ink/10 bg-white p-1 [&_svg]:size-full" role="img" aria-label="Check-in QR code">
                      <small v-if="qr[s.id]!.err" class="text-red-700">{{ qr[s.id]!.err }}</small>
                      <div v-else-if="qr[s.id]!.svg" class="size-full" v-html="qr[s.id]!.svg" />
                      <small v-else class="text-ink/50">{{ qr[s.id]!.code ? 'QR not available' : 'Loading the code…' }}</small>
                    </div>
                    <div class="min-w-[200px] flex-1 text-sm">
                      <button class="btn btn-sm btn-ink mb-2" @click="qrFull = { id: s.id, title: s.title }">Show full screen</button>
                      <p class="text-xs text-ink/55">Members scan this code to check themselves in<template v-if="qr[s.id]!.code">, or type <b class="font-mono">{{ qr[s.id]!.code }}</b> on their Home page</template>. It changes every minute or so, so it only works from this screen. Check-in is open from an hour before the start until an hour after the end.</p>
                      <p class="mt-2">
                        <template v-if="qr[s.id]!.att === null">Loading attendance…</template>
                        <span v-else-if="typeof qr[s.id]!.att === 'string'" class="text-red-700">{{ qr[s.id]!.att }}</span>
                        <template v-else-if="!(qr[s.id]!.att as any[]).length">No check-ins yet.</template>
                        <template v-else><b>{{ (qr[s.id]!.att as any[]).length }} checked in:</b> {{ (qr[s.id]!.att as any[]).map((u: any) => fullName(u)).join(', ') }}</template>
                      </p>
                    </div>
                  </div>
                </div>
                <form class="mt-3 grid gap-3 md:grid-cols-3 md:items-end" @submit.prevent="addSession(w.id)">
                  <label class="fld">Title<input v-model="ns(w.id).title" required :placeholder="w.title"></label>
                  <label class="fld">Starts (Lagos time)<input v-model="ns(w.id).starts" type="datetime-local" required></label>
                  <label class="fld">Location <small class="font-normal text-ink/45">(optional)</small><input v-model="ns(w.id).location" placeholder="In person / Online"></label>
                  <label class="fld">Meeting link <small class="font-normal text-ink/45">(optional)</small><input v-model="ns(w.id).link" type="url" placeholder="https://"></label>
                  <label class="fld">Registration link (Luma) <small class="font-normal text-ink/45">(optional)</small><input v-model="ns(w.id).reg" type="url" placeholder="https://lu.ma/..."></label>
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
                    <button class="btn btn-sm btn-line" @click="toggleSubs(a.id)">Submissions</button>
                    <button class="btn btn-sm btn-line" @click="editAssignment(a, w.id)">Edit</button>
                    <button class="btn btn-sm btn-line text-red-700" :disabled="busy === `ae-${a.id}`" @click="removeAssignment(a, w.id)">Remove</button>
                  </div>
                  <form v-if="asgEdit?.id === a.id" class="mt-3 grid gap-3 rounded-2xl bg-paper p-4 md:grid-cols-2" @submit.prevent="saveAssignment">
                    <label class="fld md:col-span-2">Title<input v-model="asgEdit.title" maxlength="250" required></label>
                    <label class="fld md:col-span-2">Brief (what students should do)<textarea v-model="asgEdit.brief" rows="6" maxlength="8000" /></label>
                    <label class="fld">Pitch section<input v-model="asgEdit.section" maxlength="100" placeholder="e.g. Problem"></label>
                    <label class="fld">Template or document link<input v-model="asgEdit.template" type="url" maxlength="500" placeholder="https://"></label>
                    <label class="fld">Or upload a document <small class="font-normal text-ink/45">(replaces the link)</small><input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx" @change="pickFile(`ae-${a.id}`, $event)"></label>
                    <label class="fld">Week<select v-model="asgEdit.weekId"><option v-for="x in weeks" :key="x.id" :value="x.id">{{ weekLabel(x) }} · {{ x.title.slice(0, 40) }}</option></select></label>
                    <template v-if="asgEdit.lesson">
                      <label class="fld">Opens (Lagos time)<input v-model="asgEdit.opens" type="datetime-local"></label>
                      <label class="fld">Due (Lagos time)<input v-model="asgEdit.due" type="datetime-local"></label>
                    </template>
                    <div class="flex gap-2 md:col-span-2"><button class="btn btn-sm btn-ink" :disabled="busy === `ae-${a.id}`">Save changes</button><button type="button" class="btn btn-sm btn-line" @click="asgEdit = null">Cancel</button></div>
                  </form>
                  <div v-if="a.id in subs" class="mt-2 text-sm">
                    <p v-if="subs[a.id] === null" class="text-ink/50">Loading submissions…</p>
                    <p v-else-if="typeof subs[a.id] === 'string'" class="text-red-700">{{ subs[a.id] }}</p>
                    <p v-else-if="!(subs[a.id] as any[]).length" class="text-ink/50">No submissions yet.</p>
                    <template v-else>
                      <div v-for="x in (subs[a.id] as any[])" :key="x.id" class="mb-2">
                        <b>{{ fullName(x) }}</b> <span class="text-ink/50">· {{ x.status }}</span>
                        <p v-if="x.content" class="line-clamp-3 whitespace-pre-line text-ink/70">{{ x.content }}</p>
                        <a v-if="x.file_url" :href="x.file_url" target="_blank" rel="noopener" class="text-xs underline">Open file ↗</a>
                      </div>
                    </template>
                  </div>
                </div>
                <form class="mt-3 grid gap-3 md:grid-cols-[1fr_1fr_1fr_auto] md:items-end" @submit.prevent="addAssignment(w.id, $event)">
                  <label class="fld">Title<input v-model="na(w.id).title" required placeholder="e.g. Team and co-builder status note"></label>
                  <label class="fld">Brief <small class="font-normal text-ink/45">(optional)</small><input v-model="na(w.id).brief" placeholder="What students should turn in"></label>
                  <label class="fld">Attach a document <small class="font-normal text-ink/45">(optional, up to 3MB)</small><input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx" @change="pickFile(`a-${w.id}`, $event)"></label>
                  <button class="btn btn-sm btn-ink" :disabled="busy === `a-${w.id}`">Add assignment</button>
                </form>

                <details class="mt-4 rounded-2xl bg-paper p-4" :open="lessonOpen[w.id]" @toggle="lessonOpen[w.id] = ($event.target as HTMLDetailsElement).open">
                  <summary class="cursor-pointer text-sm font-medium">+ Add a video lesson</summary>
                  <form v-if="lessonOpen[w.id]" class="mt-4 grid gap-3" @submit.prevent="addLesson(w.id)">
                    <div class="grid gap-3 rounded-2xl border border-dashed border-ink/15 p-4">
                      <label class="fld">Quick start: pick a video from the library <small class="font-normal text-ink/45">(optional)</small>
                        <select @focus="loadLibVids" @change="pickVid(lessonOf(w.id), $event)"><option value="">Choose one to fill in the title and the video link</option><option v-for="r in libVids ?? []" :key="r.id" :value="r.file_url">{{ r.module_number ? r.module_number + '. ' : '' }}{{ r.title }}</option></select>
                      </label>
                      <div class="flex flex-wrap gap-2">
                        <button type="button" class="btn btn-sm btn-line" @click="STD.forEach(text => addQ(lessonOf(w.id), 'written', { text, min: 12 }))">+ Add 3 standard reflection questions</button>
                        <button type="button" class="btn btn-sm btn-line" @click="lessonOf(w.id).showPaste = !lessonOf(w.id).showPaste">Paste a question bank</button>
                      </div>
                      <template v-if="lessonOf(w.id).showPaste">
                        <textarea v-model="lessonOf(w.id).paste" class="field" rows="9" placeholder="Q: What is the main reason most startups fail?&#10;A) They run out of ideas&#10;*B) They build something nobody needs&#10;C) They hire too fast&#10;&#10;Q: Written question with no options becomes a written answer" />
                        <p class="text-xs text-ink/55">One question per block, with a blank line between blocks. Put a * in front of the correct option (or add a line like <b>Answer: B</b>). A question with no options becomes a written question.</p>
                        <div class="flex flex-wrap gap-2"><button type="button" class="btn btn-sm btn-ink" @click="pasteBank(lessonOf(w.id))">Add these questions</button><button type="button" class="btn btn-sm btn-line" @click="copyPrompt(lessonOf(w.id))">Copy an AI prompt</button></div>
                      </template>
                      <p v-if="lessonOf(w.id).msg" class="text-xs text-ink/70">{{ lessonOf(w.id).msg }}</p>
                    </div>
                    <div class="grid gap-3 md:grid-cols-2">
                      <label class="fld">Lesson title<input v-model="lessonOf(w.id).title" required placeholder="e.g. Validating your idea"></label>
                      <label class="fld">Video link (YouTube, Vimeo or Google Drive)<input v-model="lessonOf(w.id).video" type="url" required placeholder="https://www.youtube.com/watch?v=..."></label>
                      <label class="fld md:col-span-2">What the lesson is about <small class="font-normal text-ink/45">(optional)</small><input v-model="lessonOf(w.id).brief" placeholder="One line students see under the title"></label>
                      <label class="fld">Opens (Lagos time, optional)<input v-model="lessonOf(w.id).opens" type="datetime-local"></label>
                      <label class="fld">Due (Lagos time, optional)<input v-model="lessonOf(w.id).due" type="datetime-local"></label>
                      <label class="fld">Video length, minutes<input v-model="lessonOf(w.id).watch" type="number" min="0" max="600" placeholder="e.g. 12"></label>
                      <label class="fld">Learning path stage (Club, optional)<select v-model="lessonOf(w.id).stage"><option value="">None</option><option v-for="(l, k) in STAGES" :key="k" :value="k">{{ l }}</option></select></label>
                      <label class="fld">Summary: at least this many words<input v-model="lessonOf(w.id).words" type="number" min="20" max="400"></label>
                      <label class="fld">Pass mark on the multiple choice, %<input v-model="lessonOf(w.id).pass" type="number" min="0" max="100"></label>
                    </div>
                    <label class="flex items-center gap-2 text-sm"><input v-model="lessonOf(w.id).auto" type="checkbox"> Mark it complete automatically when they finish (you can still send any back)</label>
                    <div v-for="(q, qi) in lessonOf(w.id).questions" :key="qi" class="grid gap-2 rounded-2xl bg-white p-4">
                      <template v-if="q.type === 'choice'">
                        <label class="fld">Multiple choice question<input v-model="q.text" placeholder="e.g. What is the first step in validating an idea?"></label>
                        <label class="fld">Choices, one per line (2 to 6)<textarea v-model="q.opts" rows="3" placeholder="Build it&#10;Talk to customers&#10;Buy a domain" /></label>
                        <label class="fld">The right answer<select v-model="q.correct"><option v-if="!optList(q).length" value="">Add the choices first</option><option v-for="(o, oi) in optList(q)" :key="oi" :value="String(oi)">{{ o }}</option></select></label>
                        <label class="fld">Why that is the right answer <small class="font-normal text-ink/45">(optional, shown to students after they answer)</small><input v-model="q.why" maxlength="400"></label>
                      </template>
                      <template v-else>
                        <label class="fld">Written question<input v-model="q.text" placeholder="e.g. Why do founders interview customers early?"></label>
                        <label class="fld max-w-[220px]">At least this many words<input v-model="q.min" type="number" min="3" max="200"></label>
                      </template>
                      <button type="button" class="btn btn-sm btn-line w-fit" @click="lessonOf(w.id).questions.splice(qi, 1)">Remove question</button>
                    </div>
                    <div class="flex flex-wrap gap-2">
                      <button type="button" class="btn btn-sm btn-line" @click="addQ(lessonOf(w.id), 'choice')">+ Multiple choice question</button>
                      <button type="button" class="btn btn-sm btn-line" @click="addQ(lessonOf(w.id), 'written')">+ Written question</button>
                    </div>
                    <p class="text-xs text-ink/55">The video length matters: students cannot hand in until about 70 percent of it has had time to play. Multiple choice questions are marked by the hub. Written answers and the summary are checked for a real answer in their own words.</p>
                    <button class="btn btn-sm btn-ink w-fit" :disabled="busy === `l-${w.id}`">Add lesson</button>
                  </form>
                </details>
              </section>
            </div>
          </article>
        </div>
      </HubState>
    </template>

    <!-- full-screen check-in QR for a projector -->
    <Teleport to="body">
      <div v-if="qrFull && qr[qrFull.id]" class="fixed inset-0 z-[80] flex flex-col items-center justify-center bg-white p-6 text-center text-[#0a0a0a]">
        <button class="absolute right-5 top-4 grid size-10 place-items-center rounded-full bg-paper" aria-label="Close" @click="qrFull = null"><HubIcon name="close" :size="18" /></button>
        <p class="text-2xl font-extrabold">{{ qrFull.title || 'Check in' }}</p>
        <p class="mb-4 text-lg">Scan to check in</p>
        <div class="size-[min(70vh,86vw)] [&_svg]:size-full">
          <p v-if="qr[qrFull.id]!.err" class="text-red-700">{{ qr[qrFull.id]!.err }}</p>
          <div v-else-if="qr[qrFull.id]!.svg" class="size-full" v-html="qr[qrFull.id]!.svg" />
          <p v-else>Loading the code…</p>
        </div>
        <p class="mt-4 text-sm text-ink/60">The code changes every minute or so, so it only works when scanned from this screen.<template v-if="qr[qrFull.id]!.code"> Or type <b class="font-mono">{{ qr[qrFull.id]!.code }}</b> on the Hub's Home page.</template></p>
      </div>
    </Teleport>
  </div>
</template>
