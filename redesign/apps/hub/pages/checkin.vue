<script setup lang="ts">
// The attendance QR code on the projector opens /?checkin=<sessionId>&k=<code>. Not signed in? The login page runs first, then this.
import { homeFor } from '~/data/nav'
definePageMeta({ layout: 'bare' })
useHead({ title: 'Check in | Venture Built Hub' })
const route = useRoute(), { user } = useAuth()
const state = ref<'working' | 'ok' | 'bad'>('working'), msg = ref('')
onMounted(async () => {
  const sessionId = String(route.query.s || '')
  if (!sessionId) { state.value = 'bad'; msg.value = 'This check-in link is not complete. Scan the code again.'; return }
  try { const r = await api<any>('attendance', { method: 'POST', body: { sessionId, code: route.query.k || undefined } }); msg.value = `You're checked in for ${r.title}.`; state.value = 'ok' }
  catch (e: any) { msg.value = e.message || 'Couldn’t check you in.'; state.value = 'bad' }
})
</script>
<template>
  <AuthShell eyebrow="Attendance" title="Check in">
    <p v-if="state === 'working'" class="text-ink/60">Checking you in…</p>
    <p v-else :role="state === 'ok' ? 'status' : 'alert'" class="rounded-xl px-4 py-3 text-sm" :class="state === 'ok' ? 'bg-brand/20' : 'bg-coral/25'">{{ msg }}</p>
    <NuxtLink v-if="state !== 'working'" :to="homeFor(user?.role)" class="btn btn-ink mt-5 flex h-12 w-full items-center justify-center text-[15px]">Go to the Hub</NuxtLink>
  </AuthShell>
</template>
