<script setup lang="ts">
// Admin: the onboarding checklist for one cohort. Switch the lock on or off, see who has finished, remind or let people in,
// open each member's answers as a profile card (printable), download the answers as CSV, or restore them from a CSV.
const toast = useToast()
const { cohortId } = useAdminScope()

// Labels for the stored answer keys (same as the member checklist).
const OB_Q = ['Expects from the 12 weeks', 'Achieved by week 4 and week 12', 'Will give back as a volunteer', 'Where they are with an idea', 'Free times and clashes', 'Can commit to all 12 sessions?', 'Aiming for a summit exhibit place, and why', 'Anything else']
const OB_COMMIT = ['Attend every session at Opolo Hub', 'Pitch for 3 minutes at every session', 'Join all 12 classes', 'Agrees to book weekly 20-minute strategy session', 'Understands week-4 cut-off and leaderboard', 'Understands assignments are practical', 'Will volunteer for the club', 'Joined the cohort WhatsApp group', 'Agrees photo and product may be shown']
const OB_COMMIT_CLUB = ['Finish every weekly lesson by its due date', 'Write answers and summaries in their own words', 'Understands late work is marked late and progress is visible', 'Joined the Club WhatsApp group', 'Agrees photo and idea may be shown']
const OB_Q_CLUB: [string, string][] = [['q2', 'Wants to have learned or built by the summit'], ['q4', 'Why they want to pitch, or why not yet'], ['q3', 'How they will handle what might slow them down'], ['q8', 'Anything else'], ['q5', 'Where they are now (earlier written answer)'], ['q1', 'Expects from the Club class (earlier answer)']]
const OB_WHERE: Record<string, string> = { curious: 'Just curious', idea: 'Has an idea', building: 'Already building' }
const OB_PITCH: Record<string, string> = { yes: 'Yes', maybe: 'Maybe', not_yet: 'Not yet' }
const OB_SLOW: Record<string, string> = { data: 'Data or wifi', time: 'Time', work: 'Work or school', other: 'Other' }
const OB_GOALS: Record<string, string> = { learn: 'Learn how startups work', idea: 'Build and test their idea', cofounder: 'Find a co-founder or team', network: 'Meet founders and mentors', pitch: 'Get ready to pitch', jobs: 'Internships and jobs' }
const OB_HEARD: Record<string, string> = { instagram: 'Instagram', whatsapp: 'WhatsApp', friend: 'A friend', campus: 'On campus or an event', linkedin: 'LinkedIn', other: 'Somewhere else' }
const OB_FIT: Record<string, string> = { curious: 'Curious about startups and venture capital', idea: 'Has an idea to test', prototype: 'Already building something', team: 'Wants to join a team and help build' }
const OB_STUDY: Record<string, string> = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', night: 'Late night' }
const OB_NET: Record<string, string> = { yes: 'Yes', sometimes: 'Sometimes', no: 'Not really' }
const V_SKILLS: Record<string, string> = { design: 'Graphic design', social: 'Social media', video: 'Video & photography', writing: 'Writing & content', events: 'Events & logistics', ushering: 'Registration & ushering', speaking: 'MC & public speaking', tech: 'Tech & web development', research: 'Research', partners: 'Partnerships & sponsors', finance: 'Finance & budgeting', outreach: 'Community & outreach' }
const V_HOURS: Record<string, string> = { '1-2': '1 to 2 hrs a week', '3-5': '3 to 5 hrs a week', '6-10': '6 to 10 hrs a week', '10+': '10+ hrs a week' }
const V_RES: Record<string, string> = { venue: 'A venue or space', equipment: 'Projector or equipment', speakers: 'Speakers or guests', sponsors: 'Sponsors or funding', transport: 'Transport', contacts: 'Useful contacts', other: 'Something else' }
const OB_DAYS = [['fri', 'Friday']], OB_PERIODS = [['3', '3pm'], ['4', '4pm'], ['5', '5pm']]
const timeLabel = (id: string) => { const [d, pe] = id.split('-'); return `${(OB_DAYS.find(x => x[0] === d) ?? [d, d])[1]} ${(OB_PERIODS.find(x => x[0] === pe) ?? [pe, pe])[1]}` }

const data = ref<any>(null); const status = ref('idle'); const error = ref('')
async function load() {
  if (!cohortId.value) { data.value = null; status.value = 'ready'; return }
  if (!data.value) status.value = 'loading'
  try { data.value = (await api('cohortob', { query: { admin: 1, cohortId: cohortId.value } })).data; status.value = 'ready'; error.value = '' }
  catch (e: any) { error.value = e.message; status.value = 'error' }
}
watch(cohortId, () => { data.value = null; load() }, { immediate: true })

const club = computed(() => data.value?.variant === 'club')
const people = computed<any[]>(() => data.value?.people ?? [])
type Cat = 'done' | 'overdue' | 'progress' | 'new'
const catOf = (p: any): Cat => (p.completed || p.waived) ? 'done' : Date.now() > +new Date(p.dueAt) ? 'overdue' : p.parts.some((x: any) => x.done) ? 'progress' : 'new'
const counts = computed(() => { const c = { done: 0, progress: 0, new: 0, overdue: 0 }; people.value.forEach(p => c[catOf(p)]++); return c })
const pct = computed(() => people.value.length ? Math.round(counts.value.done / people.value.length * 100) : 0)
const unfinished = computed(() => people.value.filter(p => catOf(p) !== 'done'))
const filter = ref<'all' | 'unfinished' | Cat>('all')
const FILTERS: [typeof filter.value, string][] = [['all', 'Everyone'], ['unfinished', 'Not finished'], ['overdue', 'Overdue'], ['new', 'Not started'], ['done', 'Finished']]
const shown = computed(() => people.value.filter(p => filter.value === 'all' || (filter.value === 'unfinished' && catOf(p) !== 'done') || catOf(p) === filter.value))

// Best Friday time for the physical classes (cohort only).
const times = computed(() => {
  const tally: Record<string, number> = {}; let voters = 0
  people.value.forEach(p => { const t = p.expectations?.times ?? []; if (t.length) voters++; t.forEach((id: string) => { tally[id] = (tally[id] || 0) + 1 }) })
  const max = Math.max(0, ...Object.values(tally))
  const best = Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, 3).filter(x => x[1] > 0).map(([id, n]) => `${timeLabel(id)} (${n})`).join(', ')
  return { tally, voters, max, best }
})

const busy = ref('')
async function toggleRequired() {
  const d = data.value
  if (!d.required && !confirm(`Turn the checklist on for ${d.cohort}? Members who have not finished it will only see the checklist until they do.`)) return
  busy.value = 'toggle'
  try { await api('cohortob', { method: 'POST', body: { action: 'set-required', cohortId: cohortId.value, on: !d.required } }); toast(d.required ? 'Checklist turned off' : 'Checklist turned on'); await load() }
  catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
async function copyEmails() {
  const list = unfinished.value.map(p => p.email).join(', ')
  try { await navigator.clipboard.writeText(list); toast('Copied. Paste into the BCC line.') } catch { window.prompt('Copy these emails', list) }
}
const remindMsg = ref('')
async function remind() {
  if (!confirm(`Email a reminder to the ${unfinished.value.length} people who have not finished? Each person gets at most one a day, and only if their email is confirmed.`)) return
  busy.value = 'remind'; remindMsg.value = ''
  try {
    const r = (await api('cohortob', { method: 'POST', body: { action: 'remind', cohortId: cohortId.value } })).data
    remindMsg.value = `Sent ${r.sent} reminder${r.sent === 1 ? '' : 's'}.${r.skippedUnverified ? ` ${r.skippedUnverified} skipped because their email is not confirmed: use "Copy emails" for them.` : ''}${r.alreadyToday ? ` ${r.alreadyToday} already got one today.` : ''}${r.failed ? ` ${r.failed} failed.` : ''}`
    toast(`Sent ${r.sent} reminder${r.sent === 1 ? '' : 's'}`)
  } catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
async function waive(p: any) {
  const on = !p.waived
  if (on && !confirm('Let this person into the hub without finishing the checklist?')) return
  busy.value = `w-${p.id}`
  try { await api('cohortob', { method: 'POST', body: { action: 'waive', cohortId: cohortId.value, userId: p.id, on } }); toast(on ? `${p.name} let in` : `${p.name} locked again`); await load() }
  catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
async function remove(p: any) {
  if (!confirm(`Remove ${p.name} from ${data.value.cohort}?\n\nThey become a Community member. They keep their account and profile but lose access to the cohort pages. They disappear from this checklist, the volunteers, attendance and the cohort email list. You can add them back any time.`)) return
  const purgeAnswers = confirm(`Also delete ${p.name}'s saved checklist answers for this cohort?\n\nOK = delete them for good.\nCancel = keep them (hidden), in case you add them back.`)
  busy.value = `r-${p.id}`
  try { await api('members', { method: 'POST', body: { action: 'move', userIds: [p.id], to: 'community', purgeAnswers } }); toast(`${p.name} moved to Community`); await load() }
  catch (e: any) { toast(e.message) } finally { busy.value = '' }
}

const statusOf = (p: any) => p.completed ? ['Done', 'bg-mint'] : p.waived ? ['Let in by an admin', 'bg-mint'] : Date.now() > +new Date(p.dueAt) ? ['Overdue', 'bg-coral/40'] : ['In progress', '']
const dueLabel = (iso: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))

// ---- one member's profile card ----
const open = ref<any>(null); const showOpen = computed({ get: () => !!open.value, set: v => { if (!v) open.value = null } })
const url = (u: string) => { u = String(u || '').trim(); if (!u) return ''; if (/^https?:\/\//i.test(u)) return u; return /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(u) ? 'https://' + u : '' }
const whatsapp = (phone: string) => { const d = String(phone || '').replace(/\D/g, ''); if (d.length < 10) return ''; if (d.startsWith('234')) return d; if (d.startsWith('0')) return '234' + d.slice(1); return d }
const prof = computed(() => {
  const p = open.value; if (!p) return null
  const pr = p.profile ?? {}, pd = p.product ?? {}, ex = p.expectations ?? {}, cm = p.commitments ?? {}, isClub = club.value
  const COMMITS = isClub ? OB_COMMIT_CLUB : OB_COMMIT
  const blocks = ([[isClub ? 'A problem they care about' : 'Problem', pd.problem], ['Solution', pd.solution], ['Target market', pd.target_market], ['Competitors', pd.competitors], ['How it makes money', pd.revenue_model], ['Traction so far', pd.traction], ['Team', pd.team]] as [string, string][])
  const clubTaps: [string, any][] = isClub ? [['Wants from the Club', (ex.goals ?? []).map((k: string) => OB_GOALS[k] ?? k).join(', ')], ['Hours a week', ex.study_hours], ['Heard about us', OB_HEARD[ex.heard]], ['Where they are with building', OB_WHERE[ex.where]], ['Wants a shot at pitching', OB_PITCH[ex.pitch]], ['What might slow them down', (ex.slow ?? []).map((k: string) => OB_SLOW[k] ?? k).join(', ')]] : []
  const answered = [...clubTaps, ...(isClub ? OB_Q_CLUB.map(([k, q]) => [q, ex[k]]) : OB_Q.map((q, i) => [q, ex['q' + (i + 1)]]))].filter(x => x[1] && String(x[1]).trim())
  const stage = pd.stage ? String(pd.stage).charAt(0).toUpperCase() + String(pd.stage).slice(1) : ''
  return {
    p, pr, pd, ex, isClub, COMMITS, blocks: blocks.filter(b => b[1]), blank: isClub ? 0 : blocks.filter(b => !b[1]).length,
    stage: isClub ? (OB_FIT[pd.stage] ?? stage) : stage,
    school: [pr.school, [pr.department, pr.level].filter(Boolean).join(', ')].filter(Boolean).join(' · '),
    links: [pr.phone && [`tel:${pr.phone.replace(/[^\d+]/g, '')}`, `Call ${pr.phone}`], whatsapp(pr.phone) && [`https://wa.me/${whatsapp(pr.phone)}`, 'WhatsApp'], p.email && [`mailto:${p.email}`, 'Email'], url(pr.linkedin) && [url(pr.linkedin), 'LinkedIn'], url(pr.other) && [url(pr.other), 'Other link']].filter(Boolean) as [string, string][],
    agreed: COMMITS.filter((_, i) => cm['c' + (i + 1)]), missing: COMMITS.filter((_, i) => !cm['c' + (i + 1)]), cm,
    follows: [cm.f_linkedin && 'LinkedIn', cm.f_instagram && 'Instagram', cm.f_x && 'X'].filter(Boolean) as string[],
    skills: (ex.vol_skills ?? []).map((k: string) => V_SKILLS[k] ?? k), res: (ex.vol_resources ?? []).map((k: string) => V_RES[k] ?? k), hours: V_HOURS[ex.vol_hours] ?? '',
    times: (ex.times ?? []).map(timeLabel), study: (ex.study ?? []).map((x: string) => OB_STUDY[x] ?? x), net: ex.net ? (OB_NET[ex.net] ?? ex.net) : '',
    answered,
  }
})
// Opens just this profile in its own window, ready to print or save as a PDF. The page's own styles go with it.
const card = ref<HTMLElement>()
function printProfile() {
  if (!card.value || !open.value) return
  const w = window.open('', '_blank'); if (!w) { toast('Allow pop-ups for this page to print.'); return }
  const styles = [...document.querySelectorAll('style, link[rel="stylesheet"]')].map(n => n.outerHTML).join('')
  const node = card.value.cloneNode(true) as HTMLElement
  node.querySelectorAll('[data-noprint]').forEach(x => x.remove()); node.querySelectorAll('details').forEach(d => { d.open = true })
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${open.value.name.replace(/</g, '')} - Checklist</title>${styles}<style>body{margin:24px;background:#fff}.ob-card{break-inside:avoid}@media print{body{margin:0}}</style></head><body>${node.outerHTML}</body></html>`)
  w.document.close(); w.focus(); setTimeout(() => w.print(), 500)
}

// ---- CSV ----
const cell = (v: any) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'
function download(name: string, rows: any[][]) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.map(r => r.map(cell).join(',')).join('\n')], { type: 'text/csv' })); a.download = name; a.click(); URL.revokeObjectURL(a.href)
}
function downloadCsv() {
  const d = data.value; if (!d) return
  const st = (p: any) => p.completed ? 'Done' : p.waived ? 'Let in' : 'Not finished'
  const yn = (v: any) => v ? 'yes' : 'no'
  if (d.variant === 'club') {
    const head = ['Name', 'Email', 'Status', 'Phone', 'School', 'Department', 'Level', 'LinkedIn', 'Idea', 'One line', 'Problem', 'Who it is for', 'Stage', 'Follows LinkedIn', 'Follows Instagram', 'Follows X', 'Studies', 'Can watch videos online', 'Wants from the Club', 'Hours a week', 'Heard about us', ...OB_Q_CLUB.map(x => x[1])]
    const rows = d.people.map((p: any) => [p.name, p.email, st(p), p.profile.phone, p.profile.school, p.profile.department, p.profile.level, p.profile.linkedin, p.product.product_name, p.product.one_liner, p.product.problem, p.product.target_market, p.product.stage,
      yn(p.commitments.f_linkedin), yn(p.commitments.f_instagram), yn(p.commitments.f_x), (p.expectations.study ?? []).map((x: string) => OB_STUDY[x] ?? x).join('; '), OB_NET[p.expectations.net] ?? '', (p.expectations.goals ?? []).map((x: string) => OB_GOALS[x] ?? x).join('; '), p.expectations.study_hours ?? '', OB_HEARD[p.expectations.heard] ?? '', ...OB_Q_CLUB.map(([k]) => p.expectations[k])])
    return download(`club-checklist-${(d.cohort || 'club').replace(/\W+/g, '-')}.csv`, [head, ...rows])
  }
  const head = ['Name', 'Email', 'Status', 'Phone', 'School', 'Department', 'Level', 'LinkedIn', 'Product', 'One line', 'Problem', 'Solution', 'Target market', 'Competitors', 'Stage', 'Revenue', 'Traction', 'Team', 'Deck', 'Follows LinkedIn', 'Follows Instagram', 'Follows X', 'Times for physical classes', 'Volunteer skills', 'Volunteer hours', 'Volunteer can bring', ...OB_Q]
  const rows = d.people.map((p: any) => [p.name, p.email, st(p), p.profile.phone, p.profile.school, p.profile.department, p.profile.level, p.profile.linkedin,
    p.product.product_name, p.product.one_liner, p.product.problem, p.product.solution, p.product.target_market, p.product.competitors, p.product.stage, p.product.revenue_model, p.product.traction, p.product.team, p.product.deck_url,
    yn(p.commitments.f_linkedin), yn(p.commitments.f_instagram), yn(p.commitments.f_x), (p.expectations.times ?? []).map(timeLabel).join('; '), (p.expectations.vol_skills ?? []).map((k: string) => V_SKILLS[k] ?? k).join('; '), V_HOURS[p.expectations.vol_hours] ?? '', (p.expectations.vol_resources ?? []).map((k: string) => V_RES[k] ?? k).join('; '),
    ...OB_Q.map((_, i) => p.expectations['q' + (i + 1)])])
  download(`cohort-checklist-${(d.cohort || 'cohort').replace(/\W+/g, '-')}.csv`, [head, ...rows])
}

// Restore checklist answers from a CSV that was downloaded here earlier (Cohort checklist format).
const fileInput = ref<HTMLInputElement>(); const importMsg = ref(''); const importOk = ref(true)
function parseCsv(t: string) {
  const rows: string[][] = []; let row: string[] = [], f = '', q = false
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++ } else q = false } else f += c }
    else if (c === '"') q = true; else if (c === ',') { row.push(f); f = '' }
    else if (c === '\n') { row.push(f); rows.push(row); row = []; f = '' } else if (c !== '\r') f += c
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row) }
  return rows
}
async function importCsv() {
  const f = fileInput.value?.files?.[0]; if (fileInput.value) fileInput.value.value = ''; if (!f) return
  if (!cohortId.value) { importOk.value = false; importMsg.value = 'Pick the cohort first.'; return }
  const rev = (m: Record<string, string>) => Object.fromEntries(Object.entries(m).map(([k, v]) => [v, k]))
  const SK = rev(V_SKILLS), HR = rev(V_HOURS), RS = rev(V_RES)
  const list = (v: string, m: Record<string, string>) => String(v || '').split(';').map(x => x.trim()).filter(x => m[x]).map(x => m[x])
  busy.value = 'import'
  try {
    const rows = parseCsv((await f.text()).replace(/^﻿/, ''))
    const head = rows.shift() ?? [], ix = (n: string) => head.indexOf(n)
    if (ix('Email') < 0 || ix('Product') < 0 || ix('Volunteer can bring') < 0) { importOk.value = false; importMsg.value = 'This is not a Cohort checklist CSV. Use the file called cohort-checklist-...csv.'; return }
    const g = (r: string[], n: string) => (r[ix(n)] || '').trim(), qStart = ix('Volunteer can bring') + 1
    const out = rows.filter(r => g(r, 'Email')).map(r => {
      const done = g(r, 'Status') === 'Done'
      const com: Record<string, boolean> = { f_linkedin: g(r, 'Follows LinkedIn') === 'yes', f_instagram: g(r, 'Follows Instagram') === 'yes', f_x: g(r, 'Follows X') === 'yes' }
      if (done) for (let i = 1; i <= 9; i++) com['c' + i] = true
      const prod: Record<string, string> = {}
      ;[['product_name', 'Product'], ['one_liner', 'One line'], ['problem', 'Problem'], ['solution', 'Solution'], ['target_market', 'Target market'], ['competitors', 'Competitors'], ['stage', 'Stage'], ['revenue_model', 'Revenue'], ['traction', 'Traction'], ['team', 'Team'], ['deck_url', 'Deck']].forEach(([k, n]) => { if (g(r, n)) prod[k] = g(r, n) })
      const ex: Record<string, any> = {
        times: g(r, 'Times for physical classes').split(';').map(x => x.trim().toLowerCase()).map(x => { const m = x.match(/^friday (\d)pm$/); return m ? 'fri-' + m[1] : '' }).filter(Boolean),
        vol_skills: list(g(r, 'Volunteer skills'), SK), vol_resources: list(g(r, 'Volunteer can bring'), RS),
      }
      if (HR[g(r, 'Volunteer hours')]) ex.vol_hours = HR[g(r, 'Volunteer hours')]
      for (let i = 0; i < 8; i++) { const v = (r[qStart + i] || '').trim(); if (v) ex['q' + (i + 1)] = v }
      return { email: g(r, 'Email'), done, product: prod, commitments: com, expectations: ex, profile: { phone: g(r, 'Phone'), school: g(r, 'School'), department: g(r, 'Department'), level: g(r, 'Level') } }
    })
    importOk.value = true; importMsg.value = `Restoring ${out.length} people...`
    const res = (await api('cohortob', { method: 'POST', body: { action: 'import', cohortId: cohortId.value, rows: out } })).data
    importMsg.value = `Done. ${res.restored} restored, ${res.skipped} already had answers (left as they were)${res.notFound.length ? `, ${res.notFound.length} emails are not on the hub: ${res.notFound.join(', ')}` : ''}.`
    toast('Answers restored'); await load()
  } catch (e: any) { importOk.value = false; importMsg.value = e.message || 'Could not restore.'; toast(importMsg.value) } finally { busy.value = '' }
}
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Onboarding checklist" lede="The onboarding checklist for cohort members (four parts: profile, product, commitments and the expectation sheet) and for the Club (two short parts: profile, then commitments and a few taps and answers). When it is switched on for a cohort, members can use nothing else on the hub until they finish it." />
    <AdminScope>
      <button class="btn btn-sm btn-line" :disabled="!data" @click="downloadCsv">Download answers (CSV)</button>
      <button class="btn btn-sm btn-line" :disabled="!cohortId || busy === 'import'" @click="fileInput?.click()">{{ busy === 'import' ? 'Restoring…' : 'Restore answers from a downloaded CSV' }}</button>
      <input ref="fileInput" type="file" accept=".csv,text/csv" class="hidden" @change="importCsv">
    </AdminScope>
    <p v-if="importMsg" class="mb-4 rounded-2xl p-3 text-sm" :class="importOk ? 'bg-mint' : 'bg-coral/25'">{{ importMsg }}</p>

    <p v-if="!cohortId" class="card p-8 text-center text-sm text-ink/55">Create a cohort first.</p>
    <HubState v-else skeleton="list" :status="status" :error="error" :rows="6" @retry="load">
      <template v-if="data">
        <!-- the lock -->
        <section class="card mb-4 flex flex-wrap items-center gap-4 p-6">
          <div class="min-w-0 flex-1">
            <h2 class="font-semibold">Checklist is {{ data.required ? 'ON' : 'OFF' }} for {{ data.cohort }}</h2>
            <p class="text-sm text-ink/55">{{ data.required ? 'Members of this cohort who have not finished it can only see the checklist.' : 'Nobody is locked. Turn it on when you are ready for members to start.' }}</p>
          </div>
          <button class="btn btn-sm" :class="data.required ? 'btn-line' : 'btn-ink'" :disabled="busy === 'toggle'" @click="toggleRequired">{{ data.required ? 'Turn off' : 'Turn on' }}</button>
        </section>

        <!-- where everyone stands -->
        <div class="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
          <div v-for="[n, l, c] in [[counts.done, 'Finished or let in', 'text-deep'], [counts.progress, 'In progress', ''], [counts.new, 'Not started', ''], [counts.overdue, 'Overdue', counts.overdue ? 'text-red-700' : ''], ...(club ? [] : [[`${people.filter(p => p.idea?.done).length} of ${people.length}`, 'Ideas locked in', 'text-deep']])]" :key="l as string" class="card p-5">
            <p class="text-3xl font-semibold tabular-nums" :class="c as string">{{ n }}</p><p class="mt-1 text-xs text-ink/55">{{ l }}</p>
          </div>
        </div>
        <section class="card mb-4 p-6">
          <div class="h-2 overflow-hidden rounded-full bg-paper"><i class="block h-full rounded-full bg-brand transition-all" :style="{ width: pct + '%' }" /></div>
          <p class="mt-2 text-sm text-ink/55">{{ counts.done }} of {{ people.length }} finished ({{ pct }}%).</p>
          <div class="mt-4 flex flex-wrap gap-2">
            <button v-for="[k, l] in FILTERS" :key="k" class="chip" :class="filter === k && 'chip-on'" @click="filter = k">{{ l }}</button>
          </div>
          <div class="mt-4 flex flex-wrap gap-2">
            <button class="btn btn-sm btn-line" :disabled="!unfinished.length" @click="copyEmails"><HubIcon name="mail" :size="14" />Copy emails of the {{ unfinished.length }} who have not finished</button>
            <button class="btn btn-sm btn-ink" :disabled="!unfinished.length || busy === 'remind'" @click="remind">{{ busy === 'remind' ? 'Sending…' : 'Email them a reminder' }}</button>
          </div>
          <p v-if="remindMsg" class="mt-3 text-sm text-deep">{{ remindMsg }}</p>
        </section>

        <!-- Friday times -->
        <section v-if="!club" class="card mb-4 p-6">
          <h2 class="font-semibold">Best Friday time for the physical classes</h2>
          <p class="text-sm text-ink/55">{{ times.voters ? `${times.voters} of ${people.length} have picked times.${times.best ? ' Most popular: ' + times.best + '.' : ''}` : 'Nobody has picked times yet.' }}</p>
          <div class="mt-3 overflow-x-auto">
            <table class="min-w-[360px] text-sm">
              <thead><tr><th /><th v-for="[, l] in OB_PERIODS" :key="l" class="lbl px-4 py-2 text-center font-normal">{{ l }}</th></tr></thead>
              <tbody><tr v-for="[d, name] in OB_DAYS" :key="d"><td class="pr-4 font-medium">{{ name }}</td>
                <td v-for="[pe] in OB_PERIODS" :key="pe" class="rounded-lg px-4 py-2 text-center tabular-nums"
                  :class="times.max && times.tally[`${d}-${pe}`] === times.max ? 'bg-brand font-semibold' : times.tally[`${d}-${pe}`] ? 'bg-mint' : 'text-ink/40'">{{ times.tally[`${d}-${pe}`] || '-' }}</td></tr></tbody>
            </table>
          </div>
        </section>

        <!-- the list -->
        <AdminTable :rows="shown" :columns="[{ key: 'n', label: '#', class: 'w-10' }, { key: 'name', label: 'Member' }, { key: 'parts', label: 'Parts 1 to 3' }, ...(club ? [] : [{ key: 'idea', label: 'Idea' }]), { key: 'status', label: 'Status' }, { key: 'actions', label: '', class: 'text-right' }]"
          :search="p => `${p.name} ${p.email}`" :empty="people.length ? 'Nobody matches that filter.' : 'No members in this cohort yet.'">
          <template #cell-n="{ row }"><span class="text-ink/45 tabular-nums">{{ shown.indexOf(row) + 1 }}</span></template>
          <template #cell-name="{ row }"><div class="flex items-center gap-3"><HubAvatar :initials="initialsOf(row.name)" :hue="hueOf(row.id)" :src="row.profile?.photo" size="sm" /><span><span class="block font-medium">{{ row.name }}</span><span class="block text-xs text-ink/50">{{ row.email }}</span></span></div></template>
          <template #cell-parts="{ row }"><span class="flex gap-1"><span v-for="x in row.parts.filter((x: any) => !x.optional)" :key="x.key" class="grid size-6 place-items-center rounded-full text-[11px]" :class="x.done ? 'bg-brand' : 'border border-ink/20'" :title="x.key"><HubIcon v-if="x.done" name="check" :size="12" /></span></span></template>
          <template #cell-idea="{ row }">
            <template v-if="row.idea?.applies"><span v-if="row.idea.done" class="chip bg-mint">Locked in</span><span v-else-if="row.idea.overdue" class="chip bg-coral/40">Overdue</span><span v-else class="text-xs text-ink/50">Due {{ fmtDate(row.idea.dueAt) }}</span></template>
          </template>
          <template #cell-status="{ row }"><span class="chip" :class="statusOf(row)[1]">{{ statusOf(row)[0] }}</span>
            <span v-if="!row.completed && !row.waived" class="mt-1 block text-xs text-ink/45">due {{ dueLabel(row.dueAt) }}</span></template>
          <template #cell-actions="{ row }"><div class="flex justify-end gap-1.5 whitespace-nowrap">
            <button class="btn btn-sm btn-line" @click="open = row">View</button>
            <button v-if="!row.completed" class="btn btn-sm btn-line" :disabled="busy === `w-${row.id}`" @click="waive(row)">{{ row.waived ? 'Re-lock' : 'Let in' }}</button>
            <button class="btn btn-sm btn-line text-red-700" :disabled="busy === `r-${row.id}`" @click="remove(row)">Remove</button>
          </div></template>
        </AdminTable>
      </template>
    </HubState>

    <!-- One member's checklist as a profile card: who they are, their product, what they offered, what they agreed to, their own words. -->
    <HubModal v-model="showOpen" wide>
      <div v-if="prof" ref="card" class="grid gap-4">
        <div class="flex flex-wrap items-start gap-4">
          <HubAvatar :initials="initialsOf(prof.p.name)" :hue="hueOf(prof.p.id)" :src="prof.pr.photo" size="lg" />
          <div class="min-w-0 flex-1">
            <h2 class="text-xl font-semibold tracking-tight">{{ prof.p.name }}</h2>
            <p class="text-sm text-ink/55">{{ prof.school || 'School not filled in' }}</p>
            <div class="mt-2 flex flex-wrap gap-1.5"><a v-for="[href, l] in prof.links" :key="href" :href="href" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-line">{{ l }}</a></div>
          </div>
          <div class="flex flex-col items-end gap-2"><span class="chip" :class="statusOf(prof.p)[1]">{{ statusOf(prof.p)[0] }}</span>
            <button data-noprint class="btn btn-sm btn-line" @click="printProfile">Print or save as PDF</button></div>
        </div>
        <div class="grid gap-3 md:grid-cols-2">
          <section class="ob-card rounded-2xl bg-paper p-5 md:col-span-2">
            <p class="lbl">{{ prof.isClub ? 'About them' : 'Their product' }}</p>
            <p class="mt-1 flex flex-wrap items-center gap-2 font-semibold">{{ prof.pd.product_name || (prof.isClub ? '' : 'Not named yet') }} <span v-if="prof.stage" class="chip bg-mint">{{ prof.stage }}</span></p>
            <template v-if="!prof.isClub"><p v-if="prof.pd.one_liner" class="mt-1 text-sm">{{ prof.pd.one_liner }}</p><p v-else class="mt-1 text-sm text-ink/45">No one-line description yet.</p></template>
            <div class="mt-3 grid gap-3 sm:grid-cols-2"><div v-for="[l, t] in prof.blocks" :key="l"><p class="lbl">{{ l }}</p><p class="whitespace-pre-line text-sm">{{ t }}</p></div></div>
            <p v-if="prof.blank" class="mt-2 text-xs text-ink/45">{{ prof.blank }} detail{{ prof.blank === 1 ? '' : 's' }} not filled in.</p>
            <a v-if="url(prof.pd.deck_url)" :href="url(prof.pd.deck_url)" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-ink mt-3">Open pitch deck (PDF)</a>
            <p v-else-if="!prof.isClub" class="mt-2 text-xs text-ink/45">No pitch deck uploaded.</p>
          </section>
          <section v-if="prof.isClub" class="ob-card rounded-2xl bg-paper p-5">
            <p class="lbl">Studying</p>
            <p class="mt-2 text-xs font-medium text-ink/60">When they usually study</p>
            <div class="mt-1 flex flex-wrap gap-1"><span v-for="x in prof.study" :key="x" class="chip bg-white">{{ x }}</span><span v-if="!prof.study.length" class="text-xs text-ink/45">Not picked.</span></div>
            <p class="mt-3 text-xs font-medium text-ink/60">Can watch videos online</p>
            <div class="mt-1"><span v-if="prof.net" class="chip" :class="prof.ex.net === 'no' ? 'bg-coral/40' : prof.ex.net === 'yes' ? 'bg-mint' : 'bg-white'">{{ prof.net }}</span><span v-else class="text-xs text-ink/45">Not answered.</span></div>
            <p class="mt-3 text-xs font-medium text-ink/60">Follows Venture Built on</p>
            <div class="mt-1 flex flex-wrap gap-1"><span v-for="x in prof.follows" :key="x" class="chip bg-mint">{{ x }}</span><span v-if="!prof.follows.length" class="text-xs text-ink/45">Has not said they follow us.</span></div>
          </section>
          <template v-else>
            <section class="ob-card rounded-2xl bg-paper p-5">
              <p class="lbl">Volunteering</p>
              <template v-if="prof.skills.length"><p class="mt-2 text-xs font-medium text-ink/60">Can help with</p><div class="mt-1 flex flex-wrap gap-1"><span v-for="x in prof.skills" :key="x" class="chip bg-white">{{ x }}</span></div></template>
              <p v-else class="mt-2 text-xs text-ink/45">No skills picked.</p>
              <template v-if="prof.hours"><p class="mt-3 text-xs font-medium text-ink/60">Time they can give</p><span class="chip mt-1 bg-white">{{ prof.hours }}</span></template>
              <template v-if="prof.res.length"><p class="mt-3 text-xs font-medium text-ink/60">Can bring</p><div class="mt-1 flex flex-wrap gap-1"><span v-for="x in prof.res" :key="x" class="chip bg-white">{{ x }}</span></div></template>
            </section>
            <section class="ob-card rounded-2xl bg-paper p-5">
              <p class="lbl">Classes</p>
              <p class="mt-2 text-xs font-medium text-ink/60">Fridays that work</p>
              <div class="mt-1 flex flex-wrap gap-1"><span v-for="x in prof.times" :key="x" class="chip bg-white">{{ x }}</span><span v-if="!prof.times.length" class="text-xs text-ink/45">None picked.</span></div>
              <p class="mt-3 text-xs font-medium text-ink/60">Follows Venture Built on</p>
              <div class="mt-1 flex flex-wrap gap-1"><span v-for="x in prof.follows" :key="x" class="chip bg-mint">{{ x }}</span><span v-if="!prof.follows.length" class="text-xs text-ink/45">Has not said they follow us.</span></div>
            </section>
          </template>
          <section class="ob-card rounded-2xl bg-paper p-5">
            <p class="lbl">Commitments</p>
            <p v-if="!prof.missing.length" class="mt-2 flex items-center gap-2 text-sm font-medium text-deep"><HubIcon name="check" :size="14" />Agreed to all {{ prof.COMMITS.length }} commitments</p>
            <template v-else>
              <p class="mt-2 text-sm font-medium text-red-700">{{ prof.agreed.length }} of {{ prof.COMMITS.length }} agreed</p>
              <p class="mt-2 text-xs font-medium text-ink/60">Has not agreed to</p>
              <ul class="mt-1 list-disc pl-5 text-sm"><li v-for="x in prof.missing" :key="x">{{ x }}</li></ul>
            </template>
            <details class="mt-3 text-sm"><summary data-noprint class="cursor-pointer text-xs text-ink/55">See all {{ prof.COMMITS.length }}</summary>
              <ul class="mt-2 grid gap-1"><li v-for="(t, i) in prof.COMMITS" :key="t" :class="prof.cm['c' + (i + 1)] ? '' : 'text-ink/45'">{{ prof.cm['c' + (i + 1)] ? '✓' : '✗' }} {{ t }}</li></ul></details>
          </section>
          <section class="ob-card rounded-2xl bg-paper p-5 md:col-span-2">
            <p class="lbl">In their own words</p>
            <div v-for="[q, a] in prof.answered" :key="q" class="mt-3"><p class="text-xs font-medium text-ink/60">{{ q }}</p><p class="whitespace-pre-line text-sm">{{ a }}</p></div>
            <p v-if="!prof.answered.length" class="mt-2 text-xs text-ink/45">No written answers yet.</p>
          </section>
        </div>
      </div>
    </HubModal>
  </div>
</template>
