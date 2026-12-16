<script setup lang="ts">
// The link in the "confirm your email" message opens /?verify=<token>, which lands here.
definePageMeta({ layout: 'bare' })
useHead({ title: 'Confirm your email | Venture Built Hub' })
const token = String(useRoute().query.token || '')
const { token: signedIn, user } = useAuth()
const state = ref<'working' | 'ok' | 'bad'>('working'), msg = ref('')
onMounted(async () => {
  try { const r = await $fetch<any>('/api/auth/verify', { method: 'POST', body: { token } }); msg.value = r.message || 'Thanks, your email is confirmed.'; state.value = 'ok' }
  catch (e: any) { msg.value = e?.data?.error || 'This link is not valid any more.'; state.value = 'bad' }
})
</script>
<template>
  <AuthShell eyebrow="Account" title="Confirm your email">
    <p v-if="state === 'working'" class="text-ink/60">One moment…</p>
    <p v-else :role="state === 'ok' ? 'status' : 'alert'" class="rounded-xl px-4 py-3 text-sm" :class="state === 'ok' ? 'bg-brand/20' : 'bg-coral/25'">{{ msg }}</p>
    <NuxtLink v-if="state !== 'working'" :to="signedIn ? '/' : '/login'" class="btn btn-ink mt-5 flex h-12 w-full items-center justify-center text-[15px]">{{ signedIn ? 'Go to the Hub' : 'Log in' }}</NuxtLink>
  </AuthShell>
</template>
