<script setup lang="ts">
// Create an account: members (they join the Club straight away), mentors and employers (the team approves them), and
// invited co-founders (/?cofounder=<token>). Same /api/auth/register as the current Hub.
import { homeFor } from '~/data/nav'
definePageMeta({ layout: 'bare' })
useHead({ title: 'Create an account | Venture Built Hub' })
const route = useRoute(), { signIn } = useAuth()
const type = ref<'student' | 'mentor' | 'employer'>('student')
const f = reactive({ firstName: '', lastName: '', email: '', password: '', organisation: '', title: '', website: '', focus: '', why: '' })
const show = ref(false), consent = ref(false), busy = ref(false), err = ref(''), legal = ref<'privacy' | 'guidelines' | null>(null)
const invite = ref<null | { token: string; email: string; firstName?: string; inviter: string; project: string }>(null), inviteErr = ref('')

onMounted(async () => {
  const t = typeof route.query.cofounder === 'string' ? route.query.cofounder : ''
  if (!/^[0-9a-f]{20,64}$/i.test(t)) return
  try {
    const r = await $fetch<any>('/api/v1/cofounder-team', { query: { token: t } })
    invite.value = { token: t, ...r.data }; f.email = r.data.email; f.firstName = r.data.firstName || ''
  } catch (e: any) { inviteErr.value = e?.data?.error || 'This invite link is no longer valid. Ask your co-founder to send a new one.' }
})

async function finish(u: { role: string }) { await navigateTo(homeFor(u.role)) }

async function submit() {
  err.value = ''
  if (!f.firstName.trim()) return (err.value = 'Enter your first name.')
  if (!/^\S+@\S+\.\S+$/.test(f.email)) return (err.value = 'Enter a valid email address.')
  if (f.password.length < 8) return (err.value = 'Choose a password with at least 8 characters.')
  if (!consent.value) return (err.value = 'Please agree to the Privacy Notice to create your account.')
  const extra: Record<string, any> = invite.value ? { inviteToken: invite.value.token }
    : type.value === 'mentor' ? { accountType: 'mentor', organisation: f.organisation, title: f.title, website: f.website, focus: f.focus, why: f.why }
    : type.value === 'employer' ? { accountType: 'employer', organisation: f.organisation, website: f.website, why: f.why } : {}
  let ref: string | undefined; try { ref = localStorage.getItem('vb_ref') || undefined } catch { /* private mode */ }
  busy.value = true
  try {
    const r = await $fetch<any>('/api/auth/register', { method: 'POST', body: { firstName: f.firstName.trim(), lastName: f.lastName.trim(), email: f.email.trim(), password: f.password, privacyAccepted: true, ref, ...extra } })
    await finish(signIn(r.token, r.user))
  } catch (e: any) { err.value = e?.data?.error || 'Can’t reach the Hub right now. Try again in a moment.' } finally { busy.value = false }
}
const TYPES = [['student', 'I’m a student or founder'], ['mentor', 'I want to mentor'], ['employer', 'I’m hiring']] as const
</script>
<template>
  <AuthShell wide eyebrow="Join" :title="invite ? 'Join your team' : 'Join Venture Built'"
    :lede="invite ? `${invite.inviter} invited you to build ${invite.project} together. Create your account to join the team.` : 'Create your member account. The Club is open to everyone, free.'">
    <p v-if="inviteErr" role="alert" class="mb-4 rounded-xl bg-coral/25 px-4 py-3 text-sm">{{ inviteErr }}</p>
    <form novalidate @submit.prevent="submit">
      <fieldset v-if="!invite" class="mb-5 flex flex-wrap gap-2">
        <legend class="mb-1.5 text-sm font-medium">I am joining as</legend>
        <button v-for="[v, l] in TYPES" :key="v" type="button" class="rounded-full border px-4 py-2 text-sm transition" :class="type === v ? 'border-ink bg-ink text-white' : 'border-ink/15 hover:border-ink/40'" :aria-pressed="type === v" @click="type = v">{{ l }}</button>
      </fieldset>
      <div class="grid gap-4 sm:grid-cols-2">
        <label class="block"><span class="mb-1.5 block text-sm font-medium">First name</span><input v-model="f.firstName" autocomplete="given-name" maxlength="100" class="field h-12" required></label>
        <label class="block"><span class="mb-1.5 block text-sm font-medium">Last name</span><input v-model="f.lastName" autocomplete="family-name" maxlength="100" class="field h-12"></label>
      </div>
      <label class="mt-4 block"><span class="mb-1.5 block text-sm font-medium">Email</span><input v-model="f.email" type="email" autocomplete="email" class="field h-12" :readonly="!!invite" placeholder="you@example.com" required></label>
      <label class="mt-4 block"><span class="mb-1.5 flex justify-between text-sm font-medium">Password <button type="button" class="text-xs font-normal text-ink/50 hover:text-ink" @click="show = !show">{{ show ? 'Hide' : 'Show' }}</button></span>
        <input v-model="f.password" :type="show ? 'text' : 'password'" autocomplete="new-password" class="field h-12" placeholder="At least 8 characters" required></label>

      <template v-if="!invite && type === 'mentor'">
        <label class="mt-4 block"><span class="mb-1.5 block text-sm font-medium">What you do, or your company</span><input v-model="f.organisation" maxlength="200" class="field h-12"></label>
        <label class="mt-4 block"><span class="mb-1.5 block text-sm font-medium">Your title <span class="font-normal text-ink/45">(optional)</span></span><input v-model="f.title" maxlength="200" class="field h-12"></label>
        <label class="mt-4 block"><span class="mb-1.5 block text-sm font-medium">Website or LinkedIn</span><input v-model="f.website" class="field h-12" placeholder="https://"></label>
        <label class="mt-4 block"><span class="mb-1.5 block text-sm font-medium">What can you help students with? <span class="font-normal text-ink/45">(optional)</span></span><input v-model="f.focus" maxlength="600" class="field h-12"></label>
        <label class="mt-4 block"><span class="mb-1.5 block text-sm font-medium">Why do you want to mentor?</span><textarea v-model="f.why" rows="3" maxlength="1500" class="field" /></label>
      </template>
      <template v-if="!invite && type === 'employer'">
        <label class="mt-4 block"><span class="mb-1.5 block text-sm font-medium">Company or organisation</span><input v-model="f.organisation" maxlength="160" class="field h-12"></label>
        <label class="mt-4 block"><span class="mb-1.5 block text-sm font-medium">Website or LinkedIn</span><input v-model="f.website" class="field h-12" placeholder="https://"></label>
        <label class="mt-4 block"><span class="mb-1.5 block text-sm font-medium">What you do and who you hire</span><textarea v-model="f.why" rows="3" maxlength="1000" class="field" /></label>
      </template>
      <p v-if="!invite && type !== 'student'" class="mt-3 text-xs text-ink/55">The Venture Built team approves {{ type === 'mentor' ? 'mentors' : 'employers' }} before they appear to students.</p>

      <label class="mt-5 flex cursor-pointer items-start gap-2.5 text-sm text-ink/70">
        <input v-model="consent" type="checkbox" class="mt-1 size-4 accent-[#00b465]">
        <span>I have read and agree to the <a href="#" class="font-medium text-deep underline" @click.prevent="legal = 'privacy'">Privacy Notice</a> and the <a href="#" class="font-medium text-deep underline" @click.prevent="legal = 'guidelines'">Community Guidelines</a>.
          <small class="block text-ink/50">Under 18? Please make sure a parent or guardian knows you’re joining.</small></span>
      </label>

      <p v-if="err" role="alert" class="mt-4 rounded-xl bg-coral/25 px-4 py-3 text-sm">{{ err }}</p>
      <button class="btn btn-ink mt-5 h-12 w-full text-[15px]" :disabled="busy || !consent">{{ busy ? 'Creating…' : 'Create account' }}</button>
    </form>
    <GoogleSignIn v-if="!invite" @done="finish" @error="m => (err = m)" />
    <LegalNotice :kind="legal" @close="legal = null" />
    <template #foot>Already a member? <NuxtLink to="/login" class="font-medium text-deep underline underline-offset-4">Log in</NuxtLink></template>
  </AuthShell>
</template>
