<script setup lang="ts">
definePageMeta({ layout: 'bare' })
useHead({ title: 'Forgot password | Venture Built Hub' })
const email = ref(''), busy = ref(false), err = ref(''), sent = ref('')
async function submit() {
  err.value = ''
  if (!/^\S+@\S+\.\S+$/.test(email.value)) return (err.value = 'Enter the email you signed up with.')
  busy.value = true
  try { const r = await $fetch<any>('/api/auth/forgot', { method: 'POST', body: { email: email.value.trim() } }); sent.value = r.message || 'If that email has an account, we have sent a link to choose a new password.' }
  catch (e: any) { err.value = e?.data?.error || 'Can’t reach the Hub right now. Try again in a moment.' } finally { busy.value = false }
}
</script>
<template>
  <AuthShell eyebrow="Account" title="Forgot your password?" lede="Enter your email and we will send you a link to choose a new one.">
    <p v-if="sent" role="status" class="rounded-xl bg-brand/20 px-4 py-3 text-sm">{{ sent }}</p>
    <form v-else novalidate @submit.prevent="submit">
      <label class="block"><span class="mb-1.5 block text-sm font-medium">Email</span>
        <input v-model="email" type="email" autocomplete="email" class="field h-12" placeholder="you@example.com" required></label>
      <p v-if="err" role="alert" class="mt-4 rounded-xl bg-coral/25 px-4 py-3 text-sm">{{ err }}</p>
      <button class="btn btn-ink mt-5 h-12 w-full text-[15px]" :disabled="busy">{{ busy ? 'Sending…' : 'Send me a link' }}</button>
    </form>
    <template #foot><NuxtLink to="/login" class="font-medium text-deep underline underline-offset-4">Back to log in</NuxtLink></template>
  </AuthShell>
</template>
