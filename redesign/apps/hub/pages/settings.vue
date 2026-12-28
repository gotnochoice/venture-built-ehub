<script setup lang="ts">
// Notifications, privacy, blocked people and feedback in one place.
const { user } = useAuth(); const toast = useToast(); const route = useRoute()
const NOTIF: [string, string, string][] = [
  ['messages', 'Messages', 'Someone sends you a direct message'], ['connections', 'Connection requests', 'Requests and accepted connections'],
  ['replies', 'Replies', 'Replies to your posts in Community'], ['announcements', 'Announcements', 'News from the team'],
  ['opportunities', 'Opportunities', 'New jobs, grants and programmes'], ['offers', 'Offers', 'Members offering help or work'],
  ['cobuilders', 'Co-builders', 'People looking for someone like you'], ['digest', 'Weekly digest', 'A short summary once a week'],
  ['feedback', 'Feedback on your work', 'Your hand-ins are reviewed'],
]
const n = useHubData('notif-prefs', () => api('notifications'), { prefs: {}, pausedUntil: null } as any)
const prefs = computed(() => n.data.value.prefs ?? {})
async function setPref(k: string, v: boolean) {
  n.data.value = { ...n.data.value, prefs: { ...prefs.value, [k]: v } }
  try { await api('notifications', { method: 'PUT', body: { prefs: { [k]: v } } }) } catch (e: any) { toast(e.message); n.refresh() }
}
async function pause(h: number | null) {
  const pausedUntil = h ? new Date(Date.now() + h * 3600e3).toISOString() : null
  try { await api('notifications', { method: 'PUT', body: { pausedUntil } }); n.data.value = { ...n.data.value, pausedUntil }; toast(h ? `Paused for ${h} hour${h > 1 ? 's' : ''}` : 'Notifications back on') } catch (e: any) { toast(e.message) }
}

const pv = useHubData('privacy', () => api('privacy'), { settings: { hideFromDirectory: false, limitedProfile: false, requestsFrom: 'everyone' }, blocked: [] } as any)
const vis = computed(() => { const s = pv.data.value.settings ?? {}; return s.hideFromDirectory ? 'hidden' : s.limitedProfile ? 'private' : 'open' })
const VIS = [
  { v: 'open', t: 'Open', d: 'Anyone in the Hub can find you and see your full profile.' },
  { v: 'private', t: 'Private', d: 'You are in the directory, but only your name shows.' },
  { v: 'hidden', t: 'Hidden', d: 'You are not listed in the directory at all.' },
]
async function setVis(v: string) {
  const body = { hideFromDirectory: v === 'hidden', limitedProfile: v !== 'open' }
  try { await api('privacy', { method: 'PUT', body }); pv.data.value = { ...pv.data.value, settings: { ...pv.data.value.settings, ...body } }; toast('Saved') } catch (e: any) { toast(e.message) }
}
async function setFrom(v: string) { try { await api('privacy', { method: 'PUT', body: { requestsFrom: v } }); pv.data.value.settings.requestsFrom = v; toast('Saved') } catch (e: any) { toast(e.message) } }
async function unblock(b: any) { try { await api('privacy', { method: 'POST', body: { action: 'unblock', userId: b.id } }); pv.refresh(); toast(`Unblocked ${b.first_name}`) } catch (e: any) { toast(e.message) } }

const fb = reactive({ kind: 'idea', body: '', anonymous: false }); const sending = ref(false)
const KINDS = [['broken', 'Something is broken'], ['idea', 'An idea'], ['complaint', 'A complaint'], ['other', 'Something else']]
async function send() {
  sending.value = true
  try { await api('feedback', { method: 'POST', body: { ...fb, body: fb.body.trim(), page: (route.query.from as string) || 'settings' } }); fb.body = ''; toast('Thanks, the team will read it') } catch (e: any) { toast(e.message) } finally { sending.value = false }
}
const partner = computed(() => ['mentor', 'investor'].includes(user.value?.role ?? ''))
const root = ref<HTMLElement>(); useReveal(root, () => n.status.value)

// #feedback (e.g. the checklist's "Need help?" link) arrives before the section it
// points to has rendered - notifications/privacy load async, so a plain in-page anchor
// scroll fires too early and lands nowhere. Scroll to it ourselves once it's ready.
watch(() => n.status.value, async (status) => {
  if (status !== 'ready' || route.hash !== '#feedback') return
  await nextTick()
  document.getElementById('feedback')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}, { immediate: true })
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Settings" title="Notifications & privacy" lede="Choose what the Hub tells you about, who can find you, and tell us what to fix." />
    <div v-if="n.status.value !== 'ready' && n.status.value !== 'error'" class="grid gap-4 lg:grid-cols-2"><HubSkeleton variant="form" :rows="7" /><HubSkeleton variant="form" :rows="4" /></div>
    <div v-else class="grid gap-4 lg:grid-cols-2">
      <section v-if="!partner && user?.role !== 'employer'" data-r class="card p-6">
        <h2 class="text-lg font-semibold">Notifications</h2>
        <p class="mt-1 text-sm text-ink/55">These control the pop-ups and emails. Everything still shows on its page.</p>
        <div class="mt-4 flex flex-wrap items-center gap-2 rounded-2xl bg-paper p-3 text-sm">
          <template v-if="n.data.value.pausedUntil"><span class="flex-1">Paused until {{ fmtWhen(n.data.value.pausedUntil) }}</span><button class="btn btn-sm btn-ink" @click="pause(null)">Resume</button></template>
          <template v-else><span class="flex-1">Need quiet? Pause all for</span><button v-for="h in [1, 8, 24]" :key="h" class="btn btn-sm btn-line" @click="pause(h)">{{ h }}h</button></template>
        </div>
        <ul class="mt-3 divide-y divide-ink/[.07]">
          <li v-for="[k, t, d] in NOTIF.filter(x => x[0] !== 'feedback' || user?.role !== 'community_member')" :key="k" class="flex items-center gap-4 py-3">
            <div class="flex-1"><p class="text-sm font-medium">{{ t }}</p><p class="text-xs text-ink/50">{{ d }}</p></div>
            <button role="switch" :aria-checked="prefs[k] !== false" :aria-label="t" class="relative h-6 w-11 rounded-full transition" :class="prefs[k] !== false ? 'bg-brand' : 'bg-ink/15'" @click="setPref(k, prefs[k] === false)">
              <span class="absolute top-0.5 size-5 rounded-full bg-white shadow transition-all" :class="prefs[k] !== false ? 'left-[22px]' : 'left-0.5'" />
            </button>
          </li>
        </ul>
      </section>

      <div class="grid h-fit gap-4">
        <section v-if="!partner" data-r class="card p-6">
          <h2 class="text-lg font-semibold">Privacy</h2>
          <p class="lbl mt-4">Who can see you</p>
          <div class="mt-2 grid gap-2">
            <label v-for="o in VIS" :key="o.v" class="flex cursor-pointer gap-3 rounded-2xl p-3 ring-1 transition" :class="vis === o.v ? 'bg-mint/50 ring-brand' : 'ring-ink/10 hover:bg-paper'">
              <input type="radio" name="vis" :checked="vis === o.v" class="mt-1 accent-[#00b465]" @change="setVis(o.v)">
              <span><span class="block text-sm font-medium">{{ o.t }}</span><span class="block text-xs text-ink/55">{{ o.d }}</span></span>
            </label>
          </div>
          <label class="fld mt-4">Who can send you connection requests
            <select :value="pv.data.value.settings?.requestsFrom" @change="setFrom(($event.target as HTMLSelectElement).value)"><option value="everyone">Everyone in the Hub</option><option value="chapter">Only people in my chapter</option></select></label>
          <p class="lbl mt-5">Blocked</p>
          <p v-if="!pv.data.value.blocked?.length" class="mt-1 text-sm text-ink/45">You haven't blocked anyone.</p>
          <ul v-else class="mt-2 grid gap-2"><li v-for="b in pv.data.value.blocked" :key="b.id" class="flex items-center gap-3 rounded-2xl bg-paper p-2.5 text-sm"><span class="flex-1">{{ fullName(b) }}</span><button class="btn btn-sm btn-line" @click="unblock(b)">Unblock</button></li></ul>
        </section>

        <section v-if="!partner" id="feedback" data-r class="card p-6">
          <h2 class="text-lg font-semibold">Share feedback</h2>
          <p class="mt-1 text-sm text-ink/55">Bugs, ideas, complaints. The team reads every one.</p>
          <form class="mt-4 grid gap-3" @submit.prevent="send">
            <div class="flex flex-wrap gap-1.5"><button v-for="[k, l] in KINDS" :key="k" type="button" class="chip" :class="fb.kind === k && 'chip-on'" @click="fb.kind = k">{{ l }}</button></div>
            <label class="fld">Tell us more<textarea v-model="fb.body" rows="4" maxlength="2000" placeholder="What happened, or what would help?" /></label>
            <label class="flex items-center gap-2 text-sm"><input v-model="fb.anonymous" type="checkbox"> Send anonymously (we won't know it's you, so we can't reply)</label>
            <button class="btn btn-ink w-fit" :disabled="sending || fb.body.trim().length < 10">{{ sending ? 'Sending…' : 'Send feedback' }}</button>
          </form>
        </section>
        <p v-if="partner" data-r class="card p-6 text-sm text-ink/60">Mentors and investors manage their details through the Venture Built team. Email us if anything needs changing.</p>
      </div>
    </div>
  </div>
</template>
