<script setup lang="ts">
import * as C from '~/data/checklist'
import { YEARS } from '~/data/profile'
// The onboarding checklist: profile basics, your idea, commitments and the expectation sheet. Every answer saves as you type.
// When the cohort requires it, this is the only page a member can open until they submit.
definePageMeta({ layout: false })
const toast = useToast(); const { gate, check } = useChecklist()
const st = ref<any>(null); const loading = ref(true); const err = ref('')
async function load() {
  try { st.value = (await api('cohortob', { query: { status: 1, edit: 1 } })).data } catch (e: any) { err.value = e.message } finally { loading.value = false }
}
onMounted(load)
const locked = computed(() => !!st.value?.required)
const club = computed(() => st.value?.variant === 'club')
const hasList = computed(() => !!st.value?.parts)
const parts = computed<any[]>(() => st.value?.parts ?? [])
const partOf = (k: string) => parts.value.find(p => p.key === k)
const open = ref('profile')

// Answers, seeded from what is saved.
const pf = reactive<any>({}); const prod = reactive<any>({}); const com = reactive<any>({}); const ex = reactive<any>({})
watch(st, s => {
  if (!s?.profile) return
  Object.assign(pf, { firstName: s.profile.firstName ?? '', lastName: s.profile.lastName ?? '', phone: s.profile.phone, school: s.profile.school, department: s.profile.department, yearLevel: s.profile.level, linkedinUrl: s.profile.linkedin, websiteUrl: s.profile.other, photo: s.profile.photo })
  Object.assign(prod, s.product ?? {}); Object.assign(com, s.commitments ?? {})
  Object.assign(ex, { times: [], vol_skills: [], vol_resources: [], study: [], goals: [], slow: [], ...(s.expectations ?? {}) })
  const first = (s.parts ?? []).find((p: any) => !p.done && !p.optional); if (first) open.value = first.key
}, { once: true })

// Autosave: one timer per part, saved in order so answers never overwrite each other.
const timers: Record<string, any> = {}; let chain = Promise.resolve(); const saving = ref(false)
function later(part: string) { clearTimeout(timers[part]); timers[part] = setTimeout(() => { chain = chain.then(() => save(part)) }, 900) }
async function save(part: string) {
  saving.value = true
  try {
    if (part === 'profile') {
      await api('profile', { method: 'PATCH', body: { ...(pf.firstName?.trim() && pf.lastName?.trim() ? { firstName: pf.firstName, lastName: pf.lastName } : {}), phone: pf.phone, school: pf.school, department: pf.department, yearLevel: pf.yearLevel, linkedinUrl: pf.linkedinUrl, websiteUrl: pf.websiteUrl } })
      const s = (await api('cohortob', { query: { status: 1, edit: 1 } })).data; st.value = { ...st.value, parts: s.parts, complete: s.complete }
      return
    }
    const data = part === 'follow' ? Object.fromEntries(C.SOCIALS.map(([k]) => [k, !!com[k]])) : part === 'product' ? { ...prod } : part === 'commitments' ? { ...com } : { ...ex }
    const r = await api('cohortob', { method: 'POST', body: { action: 'save', part, data } })
    st.value = { ...st.value, parts: r.data.parts, complete: r.data.parts.filter((p: any) => !p.optional).every((p: any) => p.done) }
  } catch (e: any) { toast(e.message) } finally { saving.value = false; if (!locked.value) gate.value = null }   // the dashboard card re-reads it next time
}
watch(pf, () => later('profile'), { deep: true }); watch(prod, () => later('product'), { deep: true }); watch(ex, () => later('expectations'), { deep: true })
const commitKeys = computed(() => (club.value ? C.COMMIT_CLUB : C.COMMIT_COHORT).map((t, i) => [`c${i + 1}`, t]))
function tick(k: string) { com[k] = !com[k]; later(k.startsWith('f_') ? 'follow' : 'commitments') }
const tog = (list: string[], v: string) => { const i = list.indexOf(v); i >= 0 ? list.splice(i, 1) : list.push(v) }

// Photo, the same 400px square crop the profile page uses.
const photoBusy = ref(false)
async function photo(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]; if (!file) return
  photoBusy.value = true
  try {
    const img = await createImageBitmap(file); const s = Math.min(img.width, img.height); const c = document.createElement('canvas'); c.width = c.height = 400
    c.getContext('2d')!.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 400, 400)
    const up = await $fetch<any>('/api/upload', { method: 'POST', body: { kind: 'avatar', filename: 'avatar.jpg', dataBase64: c.toDataURL('image/jpeg', .86).split(',')[1] }, headers: { Authorization: `Bearer ${useAuth().token.value}` } })
    await api('profile', { method: 'PATCH', body: { profileImageUrl: up.url } }); pf.photo = up.url
  } catch (e: any) { toast(e?.data?.error || e.message || 'Photo upload is not available here yet') } finally { photoBusy.value = false }
}

// 24 hours from when you were admitted.
const now = ref(Date.now()); let tk: any; onMounted(() => { tk = setInterval(() => now.value = Date.now(), 30e3) }); onBeforeUnmount(() => clearInterval(tk))

// The accountability-buddy question, on the checklist once: answered here or any time on /buddy.
type BuddyAsk = 'pending' | 'queued' | 'paired' | 'already'
const buddyAsk = ref<BuddyAsk>('pending'); const pairedName = ref(''); const busyBuddy = ref(false)
onMounted(async () => {
  try {
    const s = (await api('buddies')).data as any
    if (s.paired) { buddyAsk.value = 'paired'; pairedName.value = [s.paired.partner.first_name, s.paired.partner.last_name].filter(Boolean).join(' ') || 'your buddy' }
    else if (s.optedIn) buddyAsk.value = 'queued'
  } catch (e: any) { buddyAsk.value = 'already' }   // endpoint unavailable (migration pending): never nag
})
async function answerBuddy(on: boolean) {
  busyBuddy.value = true
  try {
    const r = await api('buddies', { method: 'POST', body: { action: 'optin', on } })
    if (r.paired) { buddyAsk.value = 'paired'; pairedName.value = [r.partner.first_name, r.partner.last_name].filter(Boolean).join(' ') || 'your buddy'; useCelebrate().show({ icon: '🤝', title: 'Buddy matched', text: `${pairedName.value} is keeping you on track.`, to: '/buddy', cta: 'Meet your buddy' }) }
    else { buddyAsk.value = on ? 'queued' : 'already'; if (on) toast('In the queue — you\'ll be paired soon') }
  } catch (e: any) { toast(e.message); buddyAsk.value = 'already' } finally { busyBuddy.value = false }
}

const left = computed(() => { const ms = +new Date(st.value?.dueAt) - now.value; return ms > 0 ? `${Math.floor(ms / 36e5)}h ${Math.floor(ms % 36e5 / 6e4)}m left of your 24 hours` : 'Past the 24 hours: please finish now' })
const submitting = ref(false)
async function submit() {
  submitting.value = true
  try { await Promise.all(Object.keys(timers).map(k => { clearTimeout(timers[k]); return save(k) })); await api('cohortob', { method: 'POST', body: { action: 'submit' } }); toast('All done. Welcome in!'); await check(true); navigateTo('/') }
  catch (e: any) { toast(e.message) } finally { submitting.value = false }
}
const done = computed(() => parts.value.filter(p => p.done).length)
const TITLES = computed<Record<string, string>>(() => ({ profile: club.value ? 'Your details' : 'Account and profile', product: club.value ? 'What you are building' : 'Your idea', commitments: 'Commitments', expectations: club.value ? 'You and the Club' : 'Expectation sheet' }))
</script>

<template>
  <NuxtLayout :name="locked ? 'locked' : 'default'">
    <HubSkeleton v-if="loading" variant="form" :rows="5" />
    <p v-else-if="err" class="card p-6">{{ err }} <button class="underline" @click="load">Try again</button></p>
    <p v-else-if="!hasList" class="card p-8 text-center text-ink/60">You have no onboarding checklist to fill in. <NuxtLink to="/" class="underline">Go to the dashboard</NuxtLink></p>
    <template v-else>
      <section class="mb-4 rounded-[28px] bg-ink p-6 text-white md:p-8">
        <p class="lbl text-white/50">{{ st.cohort?.name }} · onboarding</p>
        <h1 class="mt-2 text-3xl font-semibold tracking-tight">{{ locked ? 'Finish your checklist to open the Hub' : 'Your onboarding answers' }}</h1>
        <p class="mt-2 text-white/65">Answers save as you type, so you can stop and come back. {{ club ? 'It takes under a minute.' : '' }}</p>
        <div class="mt-5 flex flex-wrap items-center gap-3">
          <div class="h-2 w-48 overflow-hidden rounded-full bg-white/15"><div class="h-full rounded-full bg-brand transition-all" :style="{ width: `${done / parts.length * 100}%` }" /></div>
          <span class="text-sm text-white/70">{{ done }} of {{ parts.length }} parts done</span>
          <span v-if="locked && st.dueAt" class="chip bg-white/10 text-white">{{ left }}</span>
          <span v-if="saving" class="text-xs text-white/50">Saving…</span>
        </div>
      </section>

      <!-- Accountability buddy: asked exactly once, before the checklist parts; answered here or any time on /buddy. -->
      <section v-if="buddyAsk === 'pending'" class="card mb-3 flex flex-wrap items-center gap-4 p-5">
        <span class="grid size-10 shrink-0 place-items-center rounded-2xl bg-mint font-mono text-sm">☺</span>
        <span class="min-w-0 flex-1"><span class="block font-semibold">One question before the checklist — do you want an accountability buddy?</span>
          <span class="block text-sm text-ink/55">You're paired with a member on similar work; you both see each other's progress on /buddy and can nudge each other to keep moving.</span></span>
        <span class="flex gap-2">
          <button class="btn btn-sm btn-ink" :disabled="busyBuddy" @click="answerBuddy(true)">Yes, pair me</button>
          <button class="btn btn-sm btn-line" :disabled="busyBuddy" @click="answerBuddy(false)">Not now</button>
        </span>
      </section>
      <p v-else-if="buddyAsk === 'queued'" class="card mb-3 p-4 text-sm"><b>Buddy matching on.</b> You'll be paired with the next member whose profile fits — usually within a week. <NuxtLink to="/buddy" class="underline">Your buddy page</NuxtLink>.</p>
      <p v-else-if="buddyAsk === 'paired'" class="card mb-3 flex items-center gap-3 p-4 text-sm"><HubIcon name="handshake" :size="16" /> <span>Matched with {{ pairedName }} — say hi on <NuxtLink to="/buddy" class="underline">your buddy page</NuxtLink>.</span></p>

      <div class="grid gap-3">
        <section v-for="(p, i) in parts" :key="p.key" class="card p-0">
          <button class="flex w-full items-center gap-4 p-5 text-left" :aria-expanded="open === p.key" @click="open = open === p.key ? '' : p.key">
            <span class="grid size-10 shrink-0 place-items-center rounded-2xl font-mono text-sm" :class="p.done ? 'bg-brand' : 'bg-paper'"><HubIcon v-if="p.done" name="check" :size="16" /><template v-else>{{ pad2(i + 1) }}</template></span>
            <span class="flex-1"><span class="block font-semibold">{{ TITLES[p.key] ?? p.title }} <span v-if="p.optional" class="chip ml-1">Optional</span></span>
              <span v-if="!p.done && p.missing?.length" class="block text-xs text-[#a6402a]">Still needed: {{ p.missing.join(', ') }}</span>
              <span v-else-if="p.extras?.length" class="block text-xs text-ink/50">To stand out: {{ p.extras.join(', ') }}</span></span>
            <HubIcon name="chevron" :size="16" class="text-ink/40 transition" :class="open === p.key && 'rotate-180'" />
          </button>

          <div v-if="open === p.key" class="grid gap-4 border-t border-ink/[.06] p-5">
            <!-- Part 1: profile -->
            <template v-if="p.key === 'profile'">
              <div class="grid gap-4 sm:grid-cols-2">
                <label class="fld">First name<input v-model="pf.firstName" autocomplete="given-name" maxlength="100"></label>
                <label class="fld">Last name<input v-model="pf.lastName" autocomplete="family-name" maxlength="100"></label>
              </div>
              <div class="grid gap-4 sm:grid-cols-2">
                <label class="fld">Phone or WhatsApp<input v-model="pf.phone" type="tel" maxlength="40"></label>
                <label class="fld">School<input v-model="pf.school" maxlength="120"></label>
                <label class="fld">Department<input v-model="pf.department" maxlength="100"></label>
                <label class="fld">Level<select v-model="pf.yearLevel"><option value="">—</option><option v-for="y in YEARS" :key="y">{{ y }}</option></select></label>
                <template v-if="!club">
                <label class="fld">LinkedIn<input v-model="pf.linkedinUrl" type="url" placeholder="https://linkedin.com/in/…"></label>
                <label class="fld">Other link (optional)<input v-model="pf.websiteUrl" type="url" placeholder="https://"></label>
                </template>
              </div>
              <div v-if="!club" class="flex items-center gap-3"><HubAvatar :initials="initialsOf(`${st.profile.firstName} ${st.profile.lastName}`)" :src="pf.photo" />
                <label class="btn btn-sm btn-line cursor-pointer">{{ photoBusy ? 'Uploading…' : pf.photo ? 'Change photo' : 'Add a profile photo' }}<input type="file" accept="image/*" class="hidden" @change="photo"></label></div>
              <div v-if="!club" class="grid gap-2"><p class="lbl">Follow Venture Built</p>
                <label v-for="[k, n, url] in C.SOCIALS" :key="k" class="flex items-center gap-2 text-sm"><input type="checkbox" :checked="com[k] === true" @change="tick(k)"> I follow Venture Built on {{ n }} <a :href="url" target="_blank" rel="noopener" class="text-deep underline">Open {{ n }} ↗</a></label></div>
            </template>

            <!-- Part 2: the idea -->
            <template v-else-if="p.key === 'product'">
              <template v-if="club">
                <fieldset><legend class="lbl">Which fits you best?</legend><div class="mt-2 flex flex-wrap gap-1.5"><button v-for="[k, l] in C.CLUB_FIT" :key="k" type="button" class="chip" :class="prod.stage === k && 'chip-on'" @click="prod.stage = k">{{ l }}</button></div></fieldset>
                <label class="fld">A problem you care about, or what you would like to build<textarea v-model="prod.problem" rows="3" maxlength="600" /></label>
              </template>
              <template v-else>
                <fieldset><legend class="lbl">Stage</legend><div class="mt-2 flex flex-wrap gap-1.5"><button v-for="[k, l] in C.COHORT_STAGE" :key="k" type="button" class="chip" :class="prod.stage === k && 'chip-on'" @click="prod.stage = k">{{ l }}</button></div></fieldset>
                <label v-for="[k, l, long, max] in C.PRODUCT_COHORT" :key="k" class="fld">{{ l }}<textarea v-if="long" v-model="prod[k]" rows="2" :maxlength="max" /><input v-else v-model="prod[k]" :maxlength="max"></label>
                <label class="fld">Pitch deck link (optional)<input v-model="prod.deck_url" type="url" placeholder="https://"></label>
              </template>
            </template>

            <!-- Commitments (Cohort) -->
            <template v-else-if="p.key === 'commitments'">
              <label v-for="[k, t] in commitKeys" :key="k" class="flex items-start gap-3 rounded-2xl p-3 text-sm ring-1 ring-ink/10" :class="com[k] && 'bg-mint/40 ring-brand'"><input type="checkbox" class="mt-0.5" :checked="com[k] === true" @change="tick(k)">{{ t }}</label>
              <a :href="C.WHATSAPP.cohort" target="_blank" rel="noopener" class="btn btn-sm btn-line w-fit">Join the cohort WhatsApp group ↗</a>
            </template>

            <!-- Expectations -->
            <template v-else-if="p.key === 'expectations'">
              <template v-if="club">
                <p class="lbl">Commitment</p>
                <label v-for="[k, t] in commitKeys" :key="k" class="flex items-start gap-3 rounded-2xl p-3 text-sm ring-1 ring-ink/10" :class="com[k] && 'bg-mint/40 ring-brand'"><input type="checkbox" class="mt-0.5" :checked="com[k] === true" @change="tick(k)">{{ t }}</label>
                <a :href="C.WHATSAPP.club" target="_blank" rel="noopener" class="btn btn-sm btn-line w-fit">Join the Venture Built WhatsApp Community (optional) ↗</a>
                <fieldset v-for="[label, key, opts, multi] in ([['What do you want from the Club?', 'goals', C.GOALS, true], ['Hours a week you can give', 'study_hours', C.HOURS, false]] as any[])" :key="key">
                  <legend class="lbl">{{ label }}</legend>
                  <div class="mt-2 flex flex-wrap gap-1.5"><button v-for="[k, l] in opts" :key="k" type="button" class="chip" :class="(multi ? ex[key]?.includes(k) : ex[key] === k) && 'chip-on'" @click="multi ? tog(ex[key], k) : ex[key] = k">{{ l }}</button></div>
                </fieldset>
              </template>
              <template v-else>
                <fieldset><legend class="lbl">Times that work for the physical classes (pick at least 2)</legend><div class="mt-2 flex flex-wrap gap-1.5"><button v-for="[k, l] in C.TIMES" :key="k" type="button" class="chip" :class="ex.times.includes(k) && 'chip-on'" @click="tog(ex.times, k)">{{ l }}</button></div></fieldset>
                <fieldset><legend class="lbl">What you can do as a volunteer</legend><div class="mt-2 flex flex-wrap gap-1.5"><button v-for="[k, l] in C.VOL_SKILLS" :key="k" type="button" class="chip" :class="ex.vol_skills.includes(k) && 'chip-on'" @click="tog(ex.vol_skills, k)">{{ l }}</button></div></fieldset>
                <fieldset><legend class="lbl">Volunteer hours a week</legend><div class="mt-2 flex flex-wrap gap-1.5"><button v-for="[k, l] in C.HOURS" :key="k" type="button" class="chip" :class="ex.vol_hours === k && 'chip-on'" @click="ex.vol_hours = k">{{ l }}</button></div></fieldset>
                <fieldset><legend class="lbl">Resources you can offer (optional)</legend><div class="mt-2 flex flex-wrap gap-1.5"><button v-for="[k, l] in C.VOL_RES" :key="k" type="button" class="chip" :class="ex.vol_resources.includes(k) && 'chip-on'" @click="tog(ex.vol_resources, k)">{{ l }}</button></div></fieldset>
                <template v-for="([k, q], n) in C.Q_COHORT" :key="k">
                  <fieldset v-if="k === 'q6'"><legend class="text-sm font-medium text-ink/70">{{ n + 1 }}. {{ q }}</legend><div class="mt-2 flex gap-1.5"><button v-for="v in ['yes', 'no']" :key="v" type="button" class="chip" :class="ex.q6 === v && 'chip-on'" @click="ex.q6 = v">{{ v === 'yes' ? 'Yes' : 'No' }}</button></div></fieldset>
                  <label v-else class="fld">{{ n + 1 }}. {{ q }}<textarea v-model="ex[k]" rows="2" maxlength="1500" /></label>
                </template>
              </template>
            </template>
          </div>
        </section>
      </div>

      <div class="mt-5 flex flex-wrap items-center gap-3">
        <button v-if="locked" class="btn btn-ink" :disabled="submitting || !st.complete" @click="submit">{{ submitting ? 'Sending…' : 'Finish and open the Hub' }}</button>
        <p v-if="locked && !st.complete" class="text-sm text-ink/55">Finish every part that isn't marked optional to continue.</p>
        <p v-if="!locked" class="text-sm text-ink/55">{{ st.complete ? 'Everything needed is done. You can still change your answers.' : 'Your answers are saved as you go.' }}</p>
        <NuxtLink v-if="locked" to="/settings#feedback" class="ml-auto text-sm text-ink/50 underline">Need help?</NuxtLink>
      </div>
    </template>
  </NuxtLayout>
</template>
