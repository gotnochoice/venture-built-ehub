<script setup lang="ts">
// Admin: how members use the hub, as counts only (no names or message text), plus the database setup check.
const toast = useToast()
const { chapterId, isSuper } = useAdminScope()
const days = ref(30)
const D = ref<any>(null); const status = ref('idle'); const error = ref('')

async function load() {
  if (!chapterId.value) { D.value = null; status.value = 'ready'; return }
  status.value = 'loading'
  try { D.value = (await api('analytics', { query: { chapterId: chapterId.value, days: days.value } })).data; status.value = 'ready'; error.value = '' }
  catch (e: any) { error.value = e.message; status.value = 'error' }
}
watch([chapterId, days], load, { immediate: true })

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)
function delta(now: number, prev: number | null | undefined) {
  if (prev == null || (!prev && !now)) return ''
  if (!prev) return ' · new'
  const d = Math.round(((now - prev) / prev) * 100)
  return ` · ${d > 0 ? '+' : ''}${d}% vs before`
}
const weekMax = (key: string) => Math.max(1, ...(D.value?.weekly ?? []).map((r: any) => r[key] ?? 0))

// Things worth a look, in plain words.
const attention = computed(() => {
  const d = D.value; if (!d) return []
  const out: string[] = []
  if (d.dormant) out.push(`${d.dormant} member${d.dormant === 1 ? '' : 's'} joined over a month ago and haven't done anything in 30 days. A nudge or an announcement could bring them back.`)
  if (d.activation?.joined >= 5 && d.activation.rate !== null && d.activation.rate < 50) out.push(`Only ${d.activation.rate}% of new members have done anything yet. The Get started checklist may need a push.`)
  if (d.profiles?.total >= 5 && pct(d.profiles.bio, d.profiles.total) < 40) out.push(`Only ${pct(d.profiles.bio, d.profiles.total)}% of members have written a line about themselves, which makes the directory less useful.`)
  return out
})
const kpis = computed(() => {
  const d = D.value; if (!d) return []
  return [
    ['Members', d.members?.total ?? '—', d.members ? `${d.members.new_now} new in ${d.days} days${delta(d.members.new_now, d.members.new_prev)}` : ''],
    [`Active in ${d.days} days`, d.activity?.active_period ?? '—', d.activity ? `${d.activity.rate}% of members · ${d.activity.active_7} in the last 7 days` : 'Not available yet'],
    ['New members who got going', d.activation?.rate == null ? '—' : `${d.activation.rate}%`, d.activation ? `${d.activation.acted} of ${d.activation.joined} who joined did something` : ''],
    ['Community posts', d.community?.posts ?? '—', d.community ? `${d.community.posters} people posting` : 'Not switched on yet'],
  ]
})

// Setup check: is the database missing anything the hub expects? Super admins can switch it on in one click.
const health = ref<any>(null); const checking = ref(false); const fixing = ref(false); const fix = ref<any>(null)
async function check() {
  checking.value = true; fix.value = null
  try { health.value = (await api('analytics', { query: { health: 1 } })).data } catch (e: any) { toast(e.message) } finally { checking.value = false }
}
async function applySetup() {
  if (!confirm('Run the missing database setup now?')) return
  fixing.value = true
  try { fix.value = (await api('analytics', { method: 'POST', body: { action: 'apply-setup' } })).data; toast(fix.value?.after?.ok ? 'All done. Nothing is missing now.' : 'Some steps did not work.'); await check() }
  catch (e: any) { toast(e.message) } finally { fixing.value = false }
}
const tzOk = computed(() => !health.value?.dbTimezone || /^(Etc\/)?UTC$/i.test(health.value.dbTimezone))
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Numbers" lede="How members are using the hub. Counts only: no names, emails or message text. “Active” means a member did something, not just opened the app." />
    <AdminScope :cohort="false">
      <label class="fld">Period<select v-model.number="days"><option :value="7">Last 7 days</option><option :value="30">Last 30 days</option><option :value="90">Last 90 days</option></select></label>
      <button class="btn btn-sm btn-line" :disabled="status === 'loading'" @click="load">Refresh</button>
    </AdminScope>

    <HubState skeleton="cards" :status="status" :error="error" :rows="4" :empty="!D" empty-text="Pick a chapter above." @retry="load">
      <template v-if="D">
        <div class="card mb-4 p-5" :class="attention.length || D.safety?.open_reports ? 'bg-sand' : 'bg-mint'">
          <template v-if="attention.length || D.safety?.open_reports">
            <p class="font-semibold">Needs attention</p>
            <ul class="mt-2 list-disc space-y-1 pl-5 text-sm">
              <li v-if="D.safety?.open_reports"><NuxtLink to="/admin/reports" class="font-semibold underline">{{ D.safety.open_reports }} open report{{ D.safety.open_reports === 1 ? '' : 's' }}</NuxtLink> waiting for review.</li>
              <li v-for="a in attention" :key="a">{{ a }}</li>
            </ul>
          </template>
          <p v-else class="text-sm">Nothing needs attention right now.</p>
        </div>

        <div class="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <div v-for="[l, v, sub] in kpis" :key="l" class="card p-5"><p class="text-xs text-ink/55">{{ l }}</p><p class="mt-1 text-3xl font-semibold tabular-nums">{{ v }}</p><p v-if="sub" class="mt-1 text-xs text-ink/55">{{ sub }}</p></div>
        </div>

        <div v-if="D.weekly?.length" class="mb-4 grid gap-4 md:grid-cols-2">
          <section v-for="[key, title, cls] in [['joined', 'New members per week', 'bg-sky'], ['active', 'Members doing something per week', 'bg-brand']]" :key="key" class="card p-5">
            <h2 class="font-semibold">{{ title }}</h2><p class="text-xs text-ink/55">Last {{ D.weekly.length }} weeks.</p>
            <div class="mt-4 flex h-36 items-end gap-2">
              <div v-for="w in D.weekly" :key="w.week" class="flex h-full flex-1 flex-col items-center justify-end gap-1" :title="`Week of ${fmtDate(w.week + 'T12:00:00Z')}: ${w[key]}`">
                <span class="text-[11px] tabular-nums text-ink/60">{{ w[key] }}</span>
                <div class="w-full rounded-t-md" :class="cls" :style="{ height: `${(w[key] / weekMax(key)) * 100}%`, minHeight: w[key] ? '3px' : '0' }" />
                <span class="text-[10px] text-ink/45">{{ fmtDate(w.week + 'T12:00:00Z') }}</span>
              </div>
            </div>
          </section>
        </div>

        <div class="mb-4 grid gap-4 md:grid-cols-2">
          <section class="card p-5"><h2 class="font-semibold">Who's here</h2>
            <p v-if="!D.members" class="mt-2 text-sm text-ink/55">Not switched on yet.</p>
            <div v-for="[l, n] in D.members ? [['Community', D.members.community], ['Club', D.members.club], ['Cohort', D.members.cohort]] : []" :key="l" class="mt-3 text-sm">
              <div class="flex justify-between"><span>{{ l }}</span><b>{{ pct(n, D.members.total) }}%</b></div>
              <div class="mt-1 h-2 rounded-full bg-ink/[.06]"><div class="h-2 rounded-full bg-brand" :style="{ width: `${pct(n, D.members.total)}%` }" /></div>
            </div>
          </section>
          <section class="card p-5"><h2 class="font-semibold">Profiles</h2><p class="text-xs text-ink/55">Share of members who have filled these in.</p>
            <p v-if="!D.profiles" class="mt-2 text-sm text-ink/55">Not switched on yet.</p>
            <div v-for="[l, n] in D.profiles ? [['Wrote a line about themselves', D.profiles.bio], ...(D.profiles.interests !== undefined ? [['Picked interests', D.profiles.interests]] : []), ['Added a photo', D.profiles.photo]] : []" :key="l" class="mt-3 text-sm">
              <div class="flex justify-between"><span>{{ l }}</span><b>{{ pct(n, D.profiles.total) }}%</b></div>
              <div class="mt-1 h-2 rounded-full bg-ink/[.06]"><div class="h-2 rounded-full bg-sky" :style="{ width: `${pct(n, D.profiles.total)}%` }" /></div>
            </div>
          </section>
        </div>

        <div class="mb-4 grid gap-4 md:grid-cols-2">
          <section class="card p-5"><h2 class="font-semibold">Community rooms</h2>
            <p v-if="!D.community" class="mt-2 text-sm text-ink/55">Not switched on yet.</p>
            <dl v-else class="mt-2 divide-y divide-ink/[.06] text-sm">
              <div class="flex justify-between py-2"><dt>Posts in the last {{ D.days }} days</dt><dd class="font-semibold">{{ D.community.posts }}</dd></div>
              <div class="flex justify-between py-2"><dt>Live rooms</dt><dd class="font-semibold">{{ D.community.rooms }}</dd></div>
              <div v-for="r in D.community.top_rooms" :key="r.name" class="flex justify-between py-2"><dt>#{{ r.name }}</dt><dd>{{ r.posts }} posts · {{ r.people }} people</dd></div>
            </dl>
          </section>
          <section class="card p-5"><h2 class="font-semibold">Problems to Solve</h2>
            <p v-if="!D.problems" class="mt-2 text-sm text-ink/55">Not switched on yet.</p>
            <dl v-else class="mt-2 divide-y divide-ink/[.06] text-sm">
              <div class="flex justify-between py-2"><dt>Interest shown</dt><dd class="font-semibold">{{ D.problems.interests }} by {{ D.problems.members }} members</dd></div>
              <div class="flex justify-between py-2"><dt>Live problems</dt><dd class="font-semibold">{{ D.problems.live }}</dd></div>
              <div v-for="p in D.problems.top" :key="p.title" class="flex justify-between gap-3 py-2"><dt class="truncate">{{ p.title }}</dt><dd class="shrink-0">{{ p.interested }} interested</dd></div>
            </dl>
          </section>
        </div>

        <section class="card mb-4 p-5"><h2 class="font-semibold">Learning, connections and projects</h2>
          <dl class="mt-2 grid gap-x-8 text-sm sm:grid-cols-2">
            <div v-if="D.learning" class="flex justify-between border-b border-ink/[.06] py-2"><dt>Modules completed</dt><dd>{{ D.learning.completions }} by {{ D.learning.learners }} people</dd></div>
            <div v-if="D.journey" class="flex justify-between border-b border-ink/[.06] py-2"><dt>My Journey entries</dt><dd>{{ D.journey.entries }} by {{ D.journey.members }} people</dd></div>
            <div v-if="D.sessions" class="flex justify-between border-b border-ink/[.06] py-2"><dt>Session check-ins</dt><dd>{{ D.sessions.checkins }} by {{ D.sessions.members }} people</dd></div>
            <div v-if="D.connections" class="flex justify-between border-b border-ink/[.06] py-2"><dt>Connection requests</dt><dd>{{ D.connections.requests }} ({{ D.connections.accepted }} accepted)</dd></div>
            <div v-if="D.connections" class="flex justify-between border-b border-ink/[.06] py-2"><dt>Direct messages sent</dt><dd>{{ D.connections.dms }} by {{ D.connections.dm_senders }} people</dd></div>
            <div v-if="D.projects" class="flex justify-between border-b border-ink/[.06] py-2"><dt>Projects (new in period)</dt><dd>{{ D.projects.total }} ({{ D.projects.new_period }})</dd></div>
            <div v-if="D.opportunities" class="flex justify-between border-b border-ink/[.06] py-2"><dt>Opportunities live / posted</dt><dd>{{ D.opportunities.live }} / {{ D.opportunities.posted_period }}</dd></div>
          </dl>
        </section>
        <p class="mb-8 text-xs text-ink/45">Updated {{ D.generatedAt ? fmtWhen(D.generatedAt) : 'just now' }}. Admins and super admins aren't counted as members.</p>
      </template>
    </HubState>

    <section class="card p-5">
      <div class="flex flex-wrap items-center gap-3">
        <div class="flex-1"><h2 class="font-semibold">Setup check</h2><p class="text-sm text-ink/55">Checks the database has every table and column the hub expects.</p></div>
        <button class="btn btn-sm btn-line" :disabled="checking" @click="check">{{ checking ? 'Checking…' : 'Run check' }}</button>
      </div>
      <div v-if="health" class="mt-4 rounded-2xl p-4 text-sm" :class="health.ok ? 'bg-mint' : 'bg-coral/25'">
        <p v-if="health.ok">All good. {{ health.checkedTables }} tables checked and nothing is missing.</p>
        <template v-else>
          <p><b>Something is missing.</b> {{ isSuper ? 'Click the button and it will be switched on for you. No SQL needed.' : 'Ask a super admin to run this fix.' }}</p>
          <button class="btn btn-sm btn-ink mt-3" :disabled="!isSuper || fixing" @click="applySetup">{{ fixing ? 'Working…' : 'Fix it for me' }}</button>
          <details class="mt-3"><summary class="cursor-pointer">What is missing</summary>
            <p v-if="health.missingTables?.length" class="mt-2">Missing tables: <code v-for="t in health.missingTables" :key="t" class="mr-2">{{ t }}</code></p>
            <p v-if="health.missingColumns?.length" class="mt-2">Missing columns: <code v-for="c in health.missingColumns" :key="c" class="mr-2">{{ c }}</code></p>
            <p v-if="health.runFiles?.length" class="mt-2">Or run these SQL files by hand, in order: <code v-for="f in health.runFiles" :key="f" class="mr-2">database/migrations/{{ f }}</code></p>
          </details>
        </template>
        <p class="mt-3 text-xs">Time check: database <b>{{ health.dbTimezone || '?' }}</b>, server <b>{{ health.serverTimezone || '?' }}</b>.
          {{ tzOk ? 'The hub stores times in UTC and shows them in Lagos time (WAT).' : 'The database is not on UTC, which can shift times. Tell the developer.' }}</p>
      </div>
      <ul v-if="fix?.results" class="mt-3 grid gap-1 text-sm">
        <li v-for="x in fix.results" :key="x.file">{{ x.ok ? '✓' : '✗' }} <code>{{ x.file }}</code> <span v-if="!x.ok" class="text-red-700">{{ x.error }}</span></li>
      </ul>
    </section>
  </div>
</template>
