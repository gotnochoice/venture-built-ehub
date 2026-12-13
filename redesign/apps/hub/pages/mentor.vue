<script setup lang="ts">
// Mentor and investor home: your application status, then the founders asking for a mentor (or funding) and your intro requests.
const toast = useToast(); const { user } = useAuth()
const st = useHubData('partner-status', () => api('partners', { query: { status: 1 } }).then(r => r.data), null as any)
const approved = computed(() => st.data.value?.application?.status === 'approved')
const founders = ref<any[]>([]); const reqs = ref<any[]>([]); const loading = ref(false)
async function load() {
  loading.value = true
  try { const [f, r] = await Promise.all([api('partners', { query: { founders: 1 } }), api('partners', { query: { requests: 1 } })]); founders.value = f.data ?? []; reqs.value = r.data ?? [] } catch (e: any) { toast(e.message) } finally { loading.value = false }
}
watch(approved, a => a && load(), { immediate: true })
const PJ: Record<string, string> = { exploring: 'Exploring', idea: 'Idea', testing: 'Testing', prototype: 'Prototype', product: 'Product', launched: 'Launched' }
const INTRO: Record<string, [string, string]> = { pending: ['Requested', 'bg-sand'], introduced: ['Introduced', 'bg-mint'], declined: ['Not this time', 'bg-paper text-ink/50'] }
const daysAgo = (iso?: string) => iso ? Math.max(0, Math.round((Date.now() - +new Date(iso)) / 864e5)) : null
const target = ref<any>(null); const note = ref(''); const busy = ref(false)
async function ask() {
  busy.value = true
  try { await api('partners', { method: 'POST', body: { action: 'request-intro', memberId: target.value.id, note: note.value.trim() } }); toast(`Intro requested. The team will check with ${target.value.first_name}.`); target.value = null; note.value = ''; load(); st.refresh() } catch (e: any) { toast(e.message) } finally { busy.value = false }
}
const s = computed(() => st.data.value?.stats ?? {})
const app = computed(() => st.data.value?.application)
const root = ref<HTMLElement>(); useReveal(root, () => st.status.value)
</script>

<template>
  <div ref="root">
    <HubHead :eyebrow="user?.role === 'investor' ? 'Investor home' : 'Mentor home'" :title="`Welcome, ${user?.firstName ?? ''}`" :lede="approved ? `${app.title ?? ''}${app.organisation ? ', ' + app.organisation : ''} · Approved ${user?.role}` : 'Thanks for offering your time to student founders.'" />
    <HubState :status="st.status.value" :error="st.error.value" :rows="2" @retry="st.refresh()">
      <!-- Not approved yet -->
      <div v-if="!approved" class="grid gap-4 md:grid-cols-2">
        <section data-r class="card p-6">
          <p class="lbl">Your application</p>
          <p class="mt-2 text-2xl font-semibold">{{ app?.status === 'declined' ? 'Not approved' : 'In review' }}</p>
          <p v-if="app?.admin_note" class="mt-2 rounded-2xl bg-paper p-3 text-sm">{{ app.admin_note }}</p>
          <p class="mt-2 text-sm text-ink/60">{{ app?.status === 'declined' ? 'Email the team if you think this is a mistake.' : 'The team checks every application by hand, usually within a few days.' }}</p>
        </section>
        <section data-r class="card p-6"><p class="lbl">What happens next</p>
          <ol class="mt-3 grid gap-3 text-sm"><li><b>1.</b> We review your application.</li><li><b>2.</b> Once approved, you see founders who asked for a {{ user?.role === 'investor' ? 'investor' : 'mentor' }}.</li><li><b>3.</b> Request an intro; we check with the founder and connect you by email.</li></ol></section>
      </div>

      <template v-else>
        <div class="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <div v-for="[n, l] in [[s.listed, `Founders asking for ${user?.role === 'investor' ? 'funding' : 'a mentor'}`], [s.requested, 'Intros you requested'], [s.waiting, 'Waiting for the team'], [s.introduced, 'Introduced']]" :key="l as string" data-r class="card p-5">
            <p class="text-3xl font-semibold">{{ n ?? 0 }}</p><p class="mt-1 text-xs text-ink/55">{{ l }}</p></div>
        </div>
        <section data-r class="card mb-4 p-5 text-sm"><p class="lbl">How it works</p>
          <p class="mt-2 text-ink/70">Founders choose to be listed here. Request an intro with a short note; the team asks the founder, and if they say yes you're introduced by email. Up to 5 requests a week.</p></section>

        <h2 class="mb-3 text-lg font-semibold">Founders who want {{ user?.role === 'investor' ? 'funding' : 'a mentor' }}</h2>
        <div v-if="loading" class="h-40 animate-pulse rounded-[22px] bg-white/70" />
        <p v-else-if="!founders.length" class="card mb-6 p-8 text-center text-ink/55">No founders are listed yet. Check back soon.</p>
        <div v-else class="mb-6 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <article v-for="f in founders" :key="f.id" data-r class="card flex flex-col p-5">
            <div class="flex items-center gap-3"><HubAvatar :initials="initialsOf(fullName(f))" :src="f.profile_image_url" :hue="hueOf(f.id)" />
              <div class="min-w-0"><p class="truncate font-semibold">{{ fullName(f) }}</p><p class="text-xs text-ink/50">{{ [f.department, f.year_level].filter(Boolean).join(' · ') }}</p></div></div>
            <p v-if="f.pitch" class="mt-3 text-sm text-ink/70">{{ f.pitch }}</p>
            <div v-if="f.project" class="mt-3 rounded-2xl bg-paper p-3 text-sm"><p class="font-medium">{{ f.project.name }}</p><p class="text-ink/60">{{ f.project.summary || f.project.problem }}</p></div>
            <div class="mt-3 flex flex-1 flex-wrap content-start gap-1.5">
              <span v-if="f.project?.stage" class="chip">{{ PJ[f.project.stage] ?? f.project.stage }}</span>
              <span v-if="f.evidence_entries" class="chip">{{ f.evidence_entries }} evidence</span>
              <span v-if="f.modules_done" class="chip">{{ f.modules_done }} modules</span>
              <span v-if="daysAgo(f.last_seen_at) != null" class="chip">Active {{ daysAgo(f.last_seen_at) === 0 ? 'today' : `${daysAgo(f.last_seen_at)}d ago` }}</span>
            </div>
            <div class="mt-4"><span v-if="f.intro_status" class="chip" :class="INTRO[f.intro_status]?.[1]">{{ INTRO[f.intro_status]?.[0] ?? f.intro_status }}</span>
              <button v-else class="btn btn-sm btn-ink" @click="target = f; note = ''">Request intro</button></div>
          </article>
        </div>

        <h2 class="mb-3 text-lg font-semibold">Your intro requests</h2>
        <p v-if="!reqs.length" class="card p-6 text-sm text-ink/55">No requests yet.</p>
        <ul v-else class="card divide-y divide-ink/[.07] p-2"><li v-for="r in reqs" :key="r.id" class="flex items-center gap-3 p-3 text-sm"><span class="flex-1">{{ fullName(r) }}</span><span class="text-xs text-ink/45">{{ fmtDate(r.created_at) }}</span><span class="chip" :class="INTRO[r.status]?.[1]">{{ INTRO[r.status]?.[0] ?? r.status }}</span></li></ul>
      </template>
    </HubState>

    <HubModal :model-value="!!target" :title="`Request an intro to ${target?.first_name}`" @update:model-value="target = null">
      <form class="grid gap-3" @submit.prevent="ask">
        <label class="fld">A short note for the founder<textarea v-model="note" rows="4" maxlength="600" placeholder="Why you'd like to help, and how" /></label>
        <button class="btn btn-ink" :disabled="busy || note.trim().length < 10">Send request</button>
      </form>
    </HubModal>
  </div>
</template>
