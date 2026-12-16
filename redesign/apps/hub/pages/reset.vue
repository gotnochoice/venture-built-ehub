<script setup lang="ts">
definePageMeta({ layout: 'bare' })
useHead({ title: 'Choose a new password | Venture Built Hub' })
const route = useRoute()
const token = String(route.query.token || '')
const password = ref(''), again = ref(''), show = ref(false), busy = ref(false), err = ref(''), done = ref(false)
async function submit() {
  err.value = ''
  if (password.value.length < 8) return (err.value = 'Choose a password with at least 8 characters.')
  if (password.value !== again.value) return (err.value = 'The two passwords do not match.')
  busy.value = true
  try { await $fetch('/api/auth/reset', { method: 'POST', body: { token, password: password.value } }); done.value = true }
  catch (e: any) { err.value = e?.data?.error || 'Can’t reach the Hub right now. Try again in a moment.' } finally { busy.value = false }
}
</script>
<template>
  <AuthShell eyebrow="Account" title="Choose a new password">
    <template v-if="done">
      <p role="status" class="rounded-xl bg-brand/20 px-4 py-3 text-sm">Your password is changed. You can log in now.</p>
      <NuxtLink to="/login" class="btn btn-ink mt-5 flex h-12 w-full items-center justify-center text-[15px]">Log in</NuxtLink>
    </template>
    <p v-else-if="!/^[0-9a-f]{64}$/.test(token)" role="alert" class="rounded-xl bg-coral/25 px-4 py-3 text-sm">This link is not valid. <NuxtLink to="/forgot" class="font-medium underline">Ask for a new one</NuxtLink>.</p>
    <form v-else novalidate @submit.prevent="submit">
      <label class="block"><span class="mb-1.5 flex justify-between text-sm font-medium">New password <button type="button" class="text-xs font-normal text-ink/50 hover:text-ink" @click="show = !show">{{ show ? 'Hide' : 'Show' }}</button></span>
        <input v-model="password" :type="show ? 'text' : 'password'" autocomplete="new-password" class="field h-12" placeholder="At least 8 characters" required></label>
      <label class="mt-4 block"><span class="mb-1.5 block text-sm font-medium">Type it again</span>
        <input v-model="again" :type="show ? 'text' : 'password'" autocomplete="new-password" class="field h-12" required></label>
      <p v-if="err" role="alert" class="mt-4 rounded-xl bg-coral/25 px-4 py-3 text-sm">{{ err }} <NuxtLink v-if="/expired|valid/.test(err)" to="/forgot" class="font-medium underline">Ask for a new link</NuxtLink></p>
      <button class="btn btn-ink mt-5 h-12 w-full text-[15px]" :disabled="busy">{{ busy ? 'Saving…' : 'Save password' }}</button>
    </form>
  </AuthShell>
</template>
