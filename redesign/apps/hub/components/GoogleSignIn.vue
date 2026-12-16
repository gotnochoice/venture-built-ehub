<script setup lang="ts">
// "Continue with Google". Shown only when the team has set GOOGLE_CLIENT_ID on the API (see docs/GOOGLE_SIGNIN.md).
// An email that already has an account signs in to it. A new email is asked to agree to the Privacy Notice first.
import type { HubUser } from '~/composables/useApi'
const emit = defineEmits<{ done: [user: HubUser, isNew: boolean]; error: [message: string] }>()
const { signIn } = useAuth()
const btn = ref<HTMLElement>(), shown = ref(false), consent = ref(false), email = ref(''), busy = ref(false), legal = ref<'privacy' | 'guidelines' | null>(null)
let pending = ''
const ref_ = () => { try { return localStorage.getItem('vb_ref') || undefined } catch { return undefined } }

async function send(credential: string, accepted: boolean) {
  busy.value = true
  try {
    const r = await $fetch<any>('/api/auth/google', { method: 'POST', body: { credential, privacyAccepted: accepted || undefined, ref: ref_() } })
    if (r.needsConsent) { pending = credential; email.value = r.email; consent.value = false; return }
    pending = ''; email.value = ''
    emit('done', signIn(r.token, r.user), !!r.isNew)
  } catch (e: any) { emit('error', e?.data?.error || 'Google sign-in failed. Please try again.') } finally { busy.value = false }
}

onMounted(async () => {
  let clientId: string | null = null
  try { clientId = (await $fetch<any>('/api/auth/google')).clientId } catch { /* not switched on */ }
  if (!clientId) return
  const start = () => {
    const g = (window as any).google
    g.accounts.id.initialize({ client_id: clientId, callback: (r: any) => send(r.credential, false), use_fedcm_for_prompt: true })
    g.accounts.id.renderButton(btn.value, { theme: 'outline', size: 'large', text: 'continue_with', shape: 'pill', width: 320 })
    shown.value = true
  }
  if ((window as any).google?.accounts) return start()
  const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = start
  document.head.appendChild(s)
})
</script>
<template>
  <div v-show="shown">
    <div class="my-5 flex items-center gap-3 text-xs text-ink/45"><span class="h-px flex-1 bg-ink/15" />or<span class="h-px flex-1 bg-ink/15" /></div>
    <div ref="btn" class="flex min-h-11 justify-center" />
    <div v-if="email" class="mt-4 rounded-2xl border border-ink/15 p-4 text-sm">
      <p>There is no Venture Built account for <b>{{ email }}</b> yet. We can create one with your Google account.</p>
      <label class="mt-3 flex cursor-pointer items-start gap-2.5">
        <input v-model="consent" type="checkbox" class="mt-1 size-4 accent-[#00b465]">
        <span>I have read and agree to the <a href="#" class="font-medium text-deep underline" @click.prevent="legal = 'privacy'">Privacy Notice</a> and the <a href="#" class="font-medium text-deep underline" @click.prevent="legal = 'guidelines'">Community Guidelines</a>.</span>
      </label>
      <button type="button" class="btn btn-ink mt-3 h-11 w-full" :disabled="!consent || busy" @click="send(pending, true)">Create my account</button>
    </div>
    <p class="mt-3 text-center text-xs text-ink/50">New here? Google creates a member account for you. Mentors and employers: use “Create an account”.</p>
    <LegalNotice :kind="legal" @close="legal = null" />
  </div>
</template>
