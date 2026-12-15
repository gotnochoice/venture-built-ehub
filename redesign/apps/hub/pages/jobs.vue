<script setup lang="ts">
// Employers: post roles for students and manage them. Verified employers go live at once; others are checked by the team.
const toast = useToast()
const jobs = useHubData('my-jobs', () => api('opportunities', { query: { mine: 1 } }).then(r => r.data), { profile: null, posts: [] } as any)
const KIND: Record<string, string> = { paid_job: 'Paid job', internship: 'Internship', volunteer: 'Volunteer', freelance: 'Freelance' }
const PAY: Record<string, string> = { paid: 'Paid', stipend: 'Stipend', unpaid: 'Unpaid' }
const MODE: Record<string, string> = { remote: 'Remote', onsite: 'On-site', hybrid: 'Hybrid' }
const STATUS: Record<string, [string, string]> = { pending: ['Waiting for the team', 'bg-sand'], published: ['Live', 'bg-mint'], declined: ['Needs changes', 'bg-coral/40'], archived: ['Closed', 'bg-paper text-ink/45'] }
const blank = () => ({ id: '', title: '', kind: 'internship', payType: 'stipend', payDetail: '', hours: '', workMode: 'remote', location: '', description: '', link: '', applyEmail: '', deadline: '', adultsOnly: false, noFees: false })
const f = reactive<any>(blank()); const editing = ref(false); const busy = ref(false)
function edit(p?: any) {
  Object.assign(f, blank(), p ? { id: p.id, title: p.title, kind: p.kind, payType: p.pay_type, payDetail: p.pay_detail ?? '', hours: p.hours ?? '', workMode: p.work_mode, location: p.location ?? '', description: p.description ?? '', link: p.link ?? '', applyEmail: p.apply_email ?? '', deadline: p.deadline?.slice(0, 10) ?? '', adultsOnly: !!p.adults_only, noFees: true } : {})
  editing.value = true
}
// Same rules as the server: a volunteer role is unpaid, a paid job is paid.
watch(() => f.kind, k => { if (k === 'volunteer') f.payType = 'unpaid'; if (k === 'paid_job') f.payType = 'paid' })
async function save() {
  busy.value = true
  try {
    const r = await api('opportunities', { method: 'POST', body: { ...f, action: f.id ? 'update' : 'post', id: f.id || undefined, deadline: f.deadline || undefined } })
    toast(r.status === 'published' ? 'Your role is live' : 'Sent to the team for a quick check'); editing.value = false; jobs.refresh()
  } catch (e: any) { toast(e.message) } finally { busy.value = false }
}
async function close(p: any) {
  if (!confirm(`Close “${p.title}”? Students won't see it any more.`)) return
  try { await api('opportunities', { method: 'POST', body: { action: 'close', id: p.id } }); toast('Closed'); jobs.refresh() } catch (e: any) { toast(e.message) }
}
const prof = computed(() => jobs.data.value?.profile)
const root = ref<HTMLElement>(); useReveal(root, () => jobs.status.value)
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Hiring" :title="prof?.company || 'My job posts'" :lede="prof?.trusted ? 'You are verified, so your posts go live straight away.' : 'The team checks each post before students see it, usually within a day.'">
      <button class="btn btn-sm btn-brand" @click="edit()">+ Post a role</button>
    </HubHead>
    <HubState skeleton="list" :status="jobs.status.value" :error="jobs.error.value" :empty="!jobs.data.value?.posts?.length" empty-text="No roles yet. Post your first one and students will see it in Opportunities." :rows="3" @retry="jobs.refresh()">
      <div class="grid gap-3">
        <article v-for="p in jobs.data.value.posts" :key="p.id" data-r class="card p-5">
          <div class="flex flex-wrap items-start gap-3">
            <div class="min-w-0 flex-1"><h2 class="font-semibold">{{ p.title }}</h2>
              <p class="text-sm text-ink/55">{{ [KIND[p.kind] ?? p.kind, p.pay_detail || PAY[p.pay_type], MODE[p.work_mode], p.hours].filter(Boolean).join(' · ') }}</p></div>
            <span class="chip" :class="STATUS[p.status]?.[1]">{{ STATUS[p.status]?.[0] ?? p.status }}</span>
          </div>
          <p v-if="p.status === 'declined' && p.reject_note" class="mt-3 rounded-2xl bg-coral/20 p-3 text-sm"><b>What to change:</b> {{ p.reject_note }}</p>
          <p v-else-if="p.status === 'pending'" class="mt-3 text-sm text-ink/55">We will email you once it's checked.</p>
          <div v-if="p.status !== 'archived'" class="mt-4 flex gap-2"><button class="btn btn-sm btn-line" @click="edit(p)">Edit</button><button class="btn btn-sm btn-line" @click="close(p)">Close</button></div>
        </article>
      </div>
    </HubState>

    <HubModal v-model="editing" :title="f.id ? 'Edit role' : 'Post a role'" wide>
      <form class="grid gap-4" @submit.prevent="save">
        <label class="fld">Role title<input v-model="f.title" required minlength="4" maxlength="120" placeholder="e.g. Product design intern"></label>
        <fieldset><legend class="lbl">Kind of role</legend><div class="mt-2 flex flex-wrap gap-1.5"><button v-for="(l, k) in KIND" :key="k" type="button" class="chip" :class="f.kind === k && 'chip-on'" @click="f.kind = k">{{ l }}</button></div></fieldset>
        <div class="grid gap-4 sm:grid-cols-2">
          <fieldset><legend class="lbl">Pay</legend><div class="mt-2 flex flex-wrap gap-1.5"><button v-for="(l, k) in PAY" :key="k" type="button" class="chip" :class="f.payType === k && 'chip-on'" :disabled="(f.kind === 'volunteer' && k !== 'unpaid') || (f.kind === 'paid_job' && k !== 'paid')" @click="f.payType = k">{{ l }}</button></div></fieldset>
          <label v-if="f.payType !== 'unpaid'" class="fld">How much<input v-model="f.payDetail" placeholder="e.g. NGN 80,000 a month"></label>
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <fieldset><legend class="lbl">Where</legend><div class="mt-2 flex flex-wrap gap-1.5"><button v-for="(l, k) in MODE" :key="k" type="button" class="chip" :class="f.workMode === k && 'chip-on'" @click="f.workMode = k">{{ l }}</button></div></fieldset>
          <label v-if="f.workMode !== 'remote'" class="fld">Location<input v-model="f.location" placeholder="City"></label>
        </div>
        <label class="fld">Hours<input v-model="f.hours" placeholder="e.g. 20 hours a week"></label>
        <label class="fld">What the role is<textarea v-model="f.description" rows="5" minlength="40" required placeholder="What they'll do, what you're looking for, and what they'll learn" /></label>
        <div class="grid gap-4 sm:grid-cols-3">
          <label class="fld">Apply link<input v-model="f.link" type="url" placeholder="https://"></label>
          <label class="fld">or apply email<input v-model="f.applyEmail" type="email"></label>
          <label class="fld">Deadline<input v-model="f.deadline" type="date"></label>
        </div>
        <label class="flex items-center gap-2 text-sm"><input v-model="f.adultsOnly" type="checkbox"> Only for applicants 18 or older</label>
        <label class="flex items-center gap-2 text-sm"><input v-model="f.noFees" type="checkbox" required> I confirm applicants will never be asked to pay anything</label>
        <button class="btn btn-ink w-fit" :disabled="busy || !f.noFees">{{ busy ? 'Saving…' : f.id ? 'Save changes' : 'Post role' }}</button>
      </form>
    </HubModal>
  </div>
</template>
