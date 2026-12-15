<script setup lang="ts">
// Admin: people who applied to a cohort. Accept, waitlist or decline each one. Waitlisted and declined people can be looked at again.
const toast = useToast()
const { cohortId, cohort } = useAdminScope()
const TABS = [['applied', 'Waiting for a decision'], ['waitlisted', 'Waitlisted'], ['declined', 'Declined']] as const
const tab = ref<'applied' | 'waitlisted' | 'declined'>('applied')
const DECIDE: [string, string, string][] = [['admitted', 'Accept', 'btn-ink'], ['waitlisted', 'Waitlist', 'btn-line'], ['declined', 'Decline', 'btn-line']]

const rows = ref<any[]>([]); const status = ref('idle'); const error = ref(''); const busy = ref('')
async function load() {
  if (!cohortId.value) { rows.value = []; status.value = 'ready'; return }
  status.value = 'loading'
  try { rows.value = (await api('memberships', { query: { cohortId: cohortId.value, status: tab.value } })).data ?? []; status.value = 'ready'; error.value = '' }
  catch (e: any) { error.value = e.message; status.value = 'error' }
}
watch([cohortId, tab], load, { immediate: true })

// Answers are saved as text, but older ones can be an object of question → answer.
function answersOf(a: any): [string, string][] {
  let v = a.answers; if (!v) return []
  if (typeof v === 'string') { try { const j = JSON.parse(v); if (j && typeof j === 'object') v = j } catch { return [['', v]] } }
  if (typeof v !== 'object') return [['', String(v)]]
  return Object.entries(v).filter(([, x]) => x != null && x !== '').map(([k, x]) => [k.replace(/[_-]+/g, ' '), Array.isArray(x) ? x.join(', ') : String(x)])
}

async function decide(a: any, to: string) {
  const name = fullName(a)
  if (to === 'declined' && !confirm(`Decline ${name}'s application?`)) return
  busy.value = a.id
  try {
    await api('memberships', { method: 'POST', body: { action: 'decide', membershipId: a.id, status: to } })
    toast(to === 'admitted' ? `${name} is in the cohort` : to === 'waitlisted' ? `${name} is on the waitlist` : `${name} was declined`)
    rows.value = rows.value.filter(x => x.id !== a.id)
  } catch (e: any) { toast(e.message || 'Could not update this application.') } finally { busy.value = '' }
}
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Applications" lede="Students who applied to a cohort. Accept, waitlist, or decline each one." />
    <AdminScope>
      <div class="tabs" role="tablist"><button v-for="[k, l] in TABS" :key="k" role="tab" class="tab" :aria-selected="tab === k" @click="tab = k">{{ l }}</button></div>
    </AdminScope>

    <HubState skeleton="list" :status="status" :error="error" :rows="3" :empty="!cohortId || !rows.length"
      :empty-text="!cohortId ? 'Pick a cohort above first.' : tab === 'applied' ? `No pending applications for ${cohort?.name ?? 'this cohort'}.` : 'Nobody here.'" @retry="load">
      <p class="mb-3 text-sm text-ink/55">{{ rows.length }} {{ rows.length === 1 ? 'person' : 'people' }}</p>
      <div class="grid gap-3">
        <article v-for="a in rows" :key="a.id" class="card p-5">
          <div class="flex flex-wrap items-start gap-3">
            <HubAvatar :initials="initialsOf(fullName(a))" :hue="hueOf(a.user_id)" />
            <div class="min-w-0 flex-1">
              <NuxtLink :to="`/members/${a.user_id}`" class="font-semibold hover:underline">{{ fullName(a) }}</NuxtLink>
              <p class="text-sm text-ink/55">{{ a.email }} · applied {{ fmtDate(a.created_at) }}</p>
            </div>
            <div class="flex flex-wrap gap-2">
              <button v-for="[to, label, cls] in DECIDE.filter(d => d[0] !== tab)" :key="to" class="btn btn-sm" :class="cls" :disabled="busy === a.id" @click="decide(a, to)">{{ label }}</button>
            </div>
          </div>
          <dl v-if="answersOf(a).length" class="mt-4 grid gap-2 rounded-2xl bg-paper/70 p-4 text-sm">
            <div v-for="([q, v], i) in answersOf(a)" :key="i"><dt v-if="q" class="lbl">{{ q }}</dt><dd class="whitespace-pre-wrap">{{ v }}</dd></div>
          </dl>
        </article>
      </div>
    </HubState>
  </div>
</template>
