<script setup lang="ts">
// Volunteers: what each cohort member can give back to the club (skills, hours, what they can bring),
// sorted into volunteer groups. "Suggest groups" sorts everyone by skill; admins can move anyone by hand.
const toast = useToast()
const { cohortId, cohort } = useAdminScope()
const V_SKILLS: Record<string, string> = { design: 'Graphic design', social: 'Social media', video: 'Video & photography', writing: 'Writing & content', events: 'Events & logistics', ushering: 'Registration & ushering', speaking: 'MC & public speaking', tech: 'Tech & web development', research: 'Research', partners: 'Partnerships & sponsors', finance: 'Finance & budgeting', outreach: 'Community & outreach' }
const V_HOURS: Record<string, string> = { '1-2': '1 to 2 hrs a week', '3-5': '3 to 5 hrs a week', '6-10': '6 to 10 hrs a week', '10+': '10+ hrs a week' }
const V_RES: Record<string, string> = { venue: 'A venue or space', equipment: 'Projector or equipment', speakers: 'Speakers or guests', sponsors: 'Sponsors or funding', transport: 'Transport', contacts: 'Useful contacts', other: 'Something else' }
const V_HOURS_GUESS: Record<string, number> = { '1-2': 1.5, '3-5': 4, '6-10': 8, '10+': 12 }
const NONE = 'Not in a group yet'

const d = ref<any>(null); const status = ref<'loading' | 'ready' | 'error'>('loading'); const error = ref('')
const isClub = computed(() => cohort.value?.kind === 'club_track')
async function load() {
  if (!cohortId.value || isClub.value) { d.value = null; status.value = 'ready'; return }
  if (!d.value) status.value = 'loading'
  try { d.value = (await api('cohortob', { query: { volunteers: 1, cohortId: cohortId.value } })).data; status.value = 'ready' }
  catch (e: any) { error.value = e.message; status.value = 'error' }
}
watch([cohortId, isClub], () => { d.value = null; load() }, { immediate: true })

// Groups the server suggests, plus any extra ones admins have made by hand.
const names = computed<string[]>(() => !d.value ? [] : [...d.value.groups, ...new Set(d.value.people.map((p: any) => p.group).filter((g: string) => g && !d.value.groups.includes(g)))] as string[])
const filter = ref('all')
watch(names, n => { if (filter.value.startsWith('g:') && !n.includes(filter.value.slice(2))) filter.value = 'all' })
const unassigned = computed(() => d.value?.people.filter((p: any) => !p.group) ?? [])
const waiting = computed(() => unassigned.value.filter((p: any) => p.skills.length).length)
const sections = computed(() => {
  if (!d.value) return []
  const out: [string, any[]][] = []; const f = filter.value
  if ((f === 'all' || f === 'none') && unassigned.value.length) out.push([NONE, unassigned.value])
  if (f === 'all' || f.startsWith('g:')) for (const g of names.value) {
    if (f !== 'all' && f !== `g:${g}`) continue
    const m = d.value.people.filter((p: any) => p.group === g); if (m.length || f !== 'all') out.push([g, m])
  }
  return out
})
const hrsOf = (list: any[]) => Math.round(list.reduce((n, p) => n + (V_HOURS_GUESS[p.hours] || 0), 0))

const suggesting = ref(false)
async function suggest() {
  suggesting.value = true
  try {
    const r = (await api('cohortob', { method: 'POST', body: { action: 'suggest-groups', cohortId: cohortId.value } })).data
    toast(`Put ${r.assigned} ${r.assigned === 1 ? 'person' : 'people'} into a group by their skills. You can move anyone with the drop-down on their card.`); await load()
  } catch (e: any) { toast(e.message) } finally { suggesting.value = false }
}

const moving = ref<string | null>(null)
async function move(p: any, ev: Event) {
  const sel = ev.target as HTMLSelectElement; let group = sel.value
  if (group === '__new') { group = (prompt('Name the new group:', '') || '').trim(); if (!group) { sel.value = p.group; return } }
  moving.value = p.id
  try { await api('cohortob', { method: 'POST', body: { action: 'set-group', cohortId: cohortId.value, userId: p.id, group } }); toast(group ? `${p.name} is in ${group}` : `${p.name} is not in a group`); await load() }
  catch (e: any) { toast(e.message); sel.value = p.group } finally { moving.value = null }
}

// Phone numbers in +234 form, so they paste straight into WhatsApp.
function intl(n: string) {
  const x = String(n || '').replace(/[^\d+]/g, '')
  if (/^0\d{10}$/.test(x)) return `+234${x.slice(1)}`; if (/^234\d{10}$/.test(x)) return `+${x}`; if (/^\d{10}$/.test(x)) return `+234${x}`; return x
}
async function copy(list: any[], withNames: boolean) {
  const has = list.filter(p => p.phone), text = has.map(p => withNames ? `${p.name}: ${intl(p.phone)}` : intl(p.phone)).join('\n')
  const msg = `${has.length} number${has.length === 1 ? '' : 's'} copied${list.length > has.length ? `. ${list.length - has.length} have no number saved` : ''}.`
  try { await navigator.clipboard.writeText(text); toast(msg) } catch { window.prompt('Copy these', text) }
}

function csv() {
  if (!d.value) return
  const q = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const rows = d.value.people.map((p: any) => [p.name, p.email, p.group, V_HOURS[p.hours] || '', p.skills.map((k: string) => V_SKILLS[k]).join('; '), p.resources.map((k: string) => V_RES[k]).join('; '), p.note])
  const text = [['Name', 'Email', 'Group', 'Hours', 'Can do', 'Can bring', 'Notes'], ...rows].map(r => r.map(q).join(',')).join('\n')
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = `volunteers-${(d.value.cohort || 'cohort').replace(/\W+/g, '-')}.csv`; a.click(); URL.revokeObjectURL(a.href)
}
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Volunteers" lede="What each cohort member can give back to the club, and the volunteer group they are in. Members choose their skills, hours and what they can bring in the checklist." />

    <AdminScope :kinds="['program', 'community']">
      <label v-if="d" class="fld min-w-48">Show<select v-model="filter"><option value="all">Everyone</option><option value="none">Not in a group</option><option v-for="g in names" :key="g" :value="`g:${g}`">{{ g }}</option></select></label>
    </AdminScope>

    <p v-if="!cohortId" class="card p-8 text-center text-sm text-ink/55">Create a cohort first.</p>
    <p v-else-if="isClub" class="card p-8 text-center text-sm text-ink/55">Volunteers are for Cohort members. Pick a Cohort above, not a Club track.</p>
    <HubState v-else skeleton="cards" :status="status" :error="error" :rows="6" @retry="load">
      <template v-if="d">
        <section class="card mb-4 flex flex-wrap items-center gap-4 p-5">
          <p class="min-w-0 flex-1 text-sm text-ink/60">{{ d.people.length }} member{{ d.people.length === 1 ? '' : 's' }}, {{ unassigned.length }} not in a group yet. About {{ Math.round(d.hoursTotal) }} volunteer hours a week in total.
            <span class="block text-ink/45">Press “Suggest groups” to sort everyone by skill, then move anyone you like.</span></p>
          <button class="btn btn-sm btn-ink" :disabled="suggesting || !d.groupsReady || !waiting" @click="suggest">{{ suggesting ? 'Sorting…' : 'Suggest groups for people without one' }}</button>
          <button class="btn btn-sm btn-line" @click="csv">Download list (CSV)</button>
        </section>
        <p v-if="!d.groupsReady" class="mb-4 rounded-2xl bg-coral/25 p-4 text-sm">Groups are not switched on yet. Run database/migrations/cohort_groups_v1.sql in Supabase to assign people.</p>

        <p v-if="!sections.length" class="card p-8 text-center text-sm text-ink/55">{{ d.people.length ? 'Nobody here.' : 'Nobody is in this cohort yet.' }}</p>
        <section v-for="[title, list] in sections" :key="title" class="mb-6">
          <div class="mb-3 flex flex-wrap items-center gap-2">
            <h2 class="text-lg font-semibold">{{ title }}</h2>
            <span class="text-sm text-ink/50">{{ list.length }} {{ list.length === 1 ? 'person' : 'people' }}<template v-if="hrsOf(list)">, about {{ hrsOf(list) }} hrs a week</template></span>
            <template v-if="list.length">
              <button class="btn btn-sm btn-line ml-auto" @click="copy(list, false)">Copy numbers</button>
              <button class="btn btn-sm btn-line" @click="copy(list, true)">Copy names and numbers</button>
            </template>
          </div>
          <p v-if="!list.length" class="text-sm text-ink/50">Nobody yet.</p>
          <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <article v-for="p in list" :key="p.id" class="card flex flex-col p-5">
              <div class="flex items-start gap-3">
                <HubAvatar :initials="initialsOf(p.name)" :hue="hueOf(p.id)" size="sm" />
                <b class="min-w-0 flex-1 leading-tight">{{ p.name }}</b>
                <span v-if="p.hours" class="chip bg-mint">{{ V_HOURS[p.hours] || p.hours }}</span>
              </div>
              <template v-if="p.skills.length"><p class="lbl mt-3">Can do</p><ul class="mt-1 list-disc pl-5 text-sm"><li v-for="k in p.skills" :key="k">{{ V_SKILLS[k] || k }}</li></ul></template>
              <p v-else class="mt-3 text-sm text-ink/50">Has not picked any skills yet.</p>
              <template v-if="p.resources.length"><p class="lbl mt-3">Can bring</p><ul class="mt-1 list-disc pl-5 text-sm"><li v-for="k in p.resources" :key="k">{{ V_RES[k] || k }}</li></ul></template>
              <p v-if="p.note" class="mt-3 rounded-xl bg-paper p-3 text-sm text-ink/70">{{ p.note }}</p>
              <p v-if="p.phone" class="mt-2 text-sm text-ink/55">{{ p.phone }}</p>
              <label class="fld mt-auto pt-3">Group
                <select :value="p.group" :disabled="!d.groupsReady || moving === p.id" :aria-label="`Group for ${p.name}`" @change="move(p, $event)">
                  <option value="">No group</option><option v-for="g in names" :key="g" :value="g">{{ g }}</option><option value="__new">New group...</option>
                </select>
              </label>
            </article>
          </div>
        </section>
      </template>
    </HubState>
  </div>
</template>
