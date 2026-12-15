<script setup lang="ts">
import { INTERESTS, LOOKING } from '~/data/profile'
import { isPartner } from '~/data/nav'
// First visit: three quick questions before the Hub opens, like the current Hub. Shown only while the profile has no onboarded_at.
const { user, logout } = useAuth(); const toast = useToast()
const me = useHubData('profile', () => api('profile').then(r => r.data), null as any)
const show = computed(() => {
  const r = user.value?.role ?? ''
  if (isPartner(r) || r === 'super_admin' || r === 'chapter_admin' || r === 'employer' || r === 'cofounder') return false
  const p = me.data.value
  return !!p && 'onboarded_at' in p && !p.onboarded_at
})
const interests = ref<string[]>([]); const here = ref<string[]>([]); const bio = ref(''); const busy = ref(false)
const tog = (l: string[], v: string, max: number) => { const i = l.indexOf(v); i >= 0 ? l.splice(i, 1) : l.length < max && l.push(v) }
const ready = computed(() => interests.value.length && here.value.length && bio.value.trim().length >= 5)
async function save() {
  busy.value = true
  try { const r = await api('profile', { method: 'PATCH', body: { interests: interests.value, lookingForOptions: here.value, bio: bio.value.trim(), onboardingDone: true } }); me.data.value = r.data; toast(`Welcome to the Hub, ${user.value?.firstName}`) } catch (e: any) { toast(e.message) } finally { busy.value = false }
}
</script>
<template>
  <Teleport to="body">
    <div v-if="show" class="fixed inset-0 z-[80] overflow-y-auto bg-ink/60 p-4 backdrop-blur-md">
      <form class="mx-auto my-8 max-w-2xl rounded-[28px] bg-white p-6 shadow-2xl md:p-10" @submit.prevent="save">
        <p class="lbl">Welcome to Venture Built</p>
        <h1 class="mt-2 text-3xl font-semibold tracking-tight">Hi {{ user?.firstName }}, three quick questions</h1>
        <p class="mt-2 text-ink/60">This helps us show you the right people, opportunities and lessons. You can change it any time in your profile.</p>
        <fieldset class="mt-7"><legend class="font-medium">1. What are you into?</legend>
          <div class="mt-3 flex flex-wrap gap-1.5"><button v-for="x in INTERESTS.slice(0, 12)" :key="x" type="button" class="chip" :class="interests.includes(x) && 'chip-on'" @click="tog(interests, x, 12)">{{ x }}</button></div></fieldset>
        <fieldset class="mt-7"><legend class="font-medium">2. What are you here for?</legend>
          <div class="mt-3 flex flex-wrap gap-1.5"><button v-for="x in LOOKING" :key="x" type="button" class="chip" :class="here.includes(x) && 'chip-on'" @click="tog(here, x, 8)">{{ x }}</button></div></fieldset>
        <label class="fld mt-7 text-base text-ink">3. One line about you<textarea v-model="bio" rows="2" maxlength="600" placeholder="e.g. Final-year engineering student building tools for farmers" /></label>
        <div class="mt-8 flex flex-wrap items-center gap-3">
          <button class="btn btn-ink" :disabled="!ready || busy">{{ busy ? 'Saving…' : 'Enter the Hub' }}</button>
          <button type="button" class="text-sm text-ink/50 underline" @click="logout()">Not you? Log out</button>
        </div>
      </form>
    </div>
  </Teleport>
</template>
