<script setup lang="ts">
import { INTERESTS, OFFER, LOOKING, YEARS, STAGES, ROLES_NEEDED, AVAILABILITY } from '~/data/profile'
// Your own profile: what other members see, and the form to change it. Every field is optional and can be cleared.
const { user } = useAuth()
const toast = useToast()
// Same cache as the welcome questions and matching, so a save anywhere shows here.
const me = useHubData('profile', () => api('profile').then(r => r.data), null as any)
const f = reactive<any>({})
const editing = ref(false)
function fill() {
  const p = me.data.value ?? {}
  Object.assign(f, {
    bio: p.bio ?? '', department: p.department ?? '', yearLevel: p.year_level ?? '', whatBuilding: p.what_building ?? '', stage: p.stage ?? '',
    lookingForRole: p.looking_for_role ?? '', availability: p.availability ?? '', lookingFor: p.looking_for ?? '', skills: (p.skills ?? []).join(', '),
    linkedinUrl: p.linkedin_url ?? '', websiteUrl: p.website_url ?? '', interests: [...(p.interests ?? [])], lookingForOptions: [...(p.looking_for_options ?? [])],
    offeringOptions: [...(p.offering_options ?? [])], offeringNote: p.offering_note ?? '', openToCoBuild: !!p.open_to_co_build, leaderboardOptIn: p.leaderboard_opt_in !== false,
  })
}
watch(() => me.status.value, s => { if (s === 'ready') { fill(); if (!me.data.value?.bio && !me.data.value?.what_building) editing.value = true } }, { immediate: true })
watch(() => me.data.value, () => { if (!editing.value) fill() })
const toggle = (list: string[], v: string, max: number) => { const i = list.indexOf(v); if (i >= 0) list.splice(i, 1); else if (list.length < max) list.push(v); else toast(`Pick up to ${max}`) }
const saving = ref(false)
async function save() {
  saving.value = true
  try {
    const body = { ...f, skills: f.skills.split(',').map((s: string) => s.trim()).filter(Boolean).slice(0, 20) }
    const r = await api('profile', { method: 'PATCH', body })
    me.data.value = r.data ?? me.data.value; editing.value = false; toast('Profile saved')
  } catch (e: any) { toast(e.message || 'Could not save') } finally { saving.value = false }
}
// Photo: cropped square to 400px on this device, then uploaded.
const photoBusy = ref(false)
async function photo(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]; if (!file) return
  photoBusy.value = true
  try {
    const img = await createImageBitmap(file); const s = Math.min(img.width, img.height)
    const c = document.createElement('canvas'); c.width = c.height = 400
    c.getContext('2d')!.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 400, 400)
    const dataBase64 = c.toDataURL('image/jpeg', .86).split(',')[1]
    const up = await $fetch<any>('/api/upload', { method: 'POST', body: { kind: 'avatar', filename: 'avatar.jpg', dataBase64 }, headers: { Authorization: `Bearer ${useAuth().token.value}` } })
    const r = await api('profile', { method: 'PATCH', body: { profileImageUrl: up.url } }); me.data.value = r.data ?? me.data.value; toast('Photo updated')
  } catch (e: any) { toast(e?.data?.error || e.message || 'Photo upload is not available here yet') } finally { photoBusy.value = false }
}
async function removePhoto() { const r = await api('profile', { method: 'PATCH', body: { profileImageUrl: '' } }); me.data.value = r.data ?? me.data.value }
const p = computed(() => me.data.value ?? {})
const name = computed(() => fullName({ first_name: user.value?.firstName, last_name: user.value?.lastName }))
const root = ref<HTMLElement>(); useReveal(root, () => me.status.value)
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Your profile" :title="name" lede="This is what other members see in the directory and when you connect. Keep it short and specific." />
    <HubState skeleton="detail" :status="me.status.value" :error="me.error.value" :rows="2" @retry="me.refresh()">
      <div class="grid gap-4 lg:grid-cols-[320px_1fr]">
        <aside data-r class="card h-fit p-6 text-center">
          <div class="mx-auto w-fit"><HubAvatar :initials="initialsOf(name)" :src="p.profile_image_url" :hue="hueOf(name)" size="lg" /></div>
          <h2 class="mt-3 text-lg font-semibold">{{ name }}</h2>
          <p class="text-sm text-ink/55">{{ [p.department, p.year_level].filter(Boolean).join(' · ') || roleLabel(user?.role) }}</p>
          <div class="mt-4 flex justify-center gap-2">
            <label class="btn btn-sm btn-line cursor-pointer">{{ photoBusy ? 'Uploading…' : 'Change photo' }}<input type="file" accept="image/*" class="hidden" @change="photo"></label>
            <button v-if="p.profile_image_url" class="btn btn-sm btn-line" @click="removePhoto">Remove</button>
          </div>
          <div class="mt-5 grid gap-2 text-left text-sm">
            <NuxtLink :to="`/members/${user?.id}`" class="btn btn-sm btn-line w-full">See it as others do</NuxtLink>
            <NuxtLink to="/settings" class="btn btn-sm btn-line w-full">Privacy & notifications</NuxtLink>
            <NuxtLink v-if="['cohort_member', 'club_member'].includes(user?.role ?? '')" to="/checklist" class="btn btn-sm btn-line w-full">Onboarding answers</NuxtLink>
          </div>
        </aside>

        <section v-if="!editing" data-r class="card p-6">
          <div class="flex items-start justify-between gap-4"><h2 class="text-lg font-semibold">About you</h2><button class="btn btn-sm btn-ink" @click="fill(); editing = true">Edit profile</button></div>
          <p class="mt-3 whitespace-pre-line text-ink/75">{{ p.bio || 'No bio yet.' }}</p>
          <dl class="mt-6 grid gap-4 sm:grid-cols-2">
            <div v-if="p.what_building"><dt class="lbl">Building</dt><dd>{{ p.what_building }} <span v-if="p.stage" class="chip ml-1">{{ STAGES[p.stage] ?? p.stage }}</span></dd></div>
            <div v-if="p.looking_for_role"><dt class="lbl">Looking for</dt><dd>{{ p.looking_for_role }}<span v-if="p.availability"> · {{ p.availability }}</span></dd></div>
            <div v-if="p.looking_for" class="sm:col-span-2"><dt class="lbl">Anything else</dt><dd>{{ p.looking_for }}</dd></div>
          </dl>
          <div v-for="[label, list] in [['Interests', p.interests], ['Skills', p.skills], ['Here for', p.looking_for_options], ['Can offer', p.offering_options]]" :key="label as string" class="mt-5">
            <p class="lbl">{{ label }}</p>
            <div class="mt-1.5 flex flex-wrap gap-1.5"><span v-for="x in (list as string[]) ?? []" :key="x" class="chip">{{ x }}</span><span v-if="!(list as string[])?.length" class="text-sm text-ink/40">Nothing yet</span></div>
          </div>
          <div class="mt-5 flex flex-wrap gap-3 text-sm"><a v-if="p.linkedin_url" :href="p.linkedin_url" target="_blank" rel="noopener" class="underline">LinkedIn</a><a v-if="p.website_url" :href="p.website_url" target="_blank" rel="noopener" class="underline">Website</a></div>
        </section>

        <form v-else data-r class="card grid gap-5 p-6" @submit.prevent="save">
          <label class="fld">About you <textarea v-model="f.bio" maxlength="600" rows="3" placeholder="One or two lines: who you are and what you care about" /></label>
          <div class="grid gap-4 sm:grid-cols-2">
            <label class="fld">Course or department <input v-model="f.department" maxlength="100"></label>
            <label class="fld">Year <select v-model="f.yearLevel"><option value="">—</option><option v-for="y in YEARS" :key="y">{{ y }}</option></select></label>
          </div>
          <fieldset><legend class="lbl">Interests <span class="text-ink/40">(up to 12)</span></legend>
            <div class="mt-2 flex flex-wrap gap-1.5"><button v-for="x in INTERESTS" :key="x" type="button" class="chip" :class="f.interests.includes(x) && 'chip-on'" @click="toggle(f.interests, x, 12)">{{ x }}</button></div></fieldset>
          <fieldset><legend class="lbl">What you’re here for <span class="text-ink/40">(up to 8)</span></legend>
            <div class="mt-2 flex flex-wrap gap-1.5"><button v-for="x in LOOKING" :key="x" type="button" class="chip" :class="f.lookingForOptions.includes(x) && 'chip-on'" @click="toggle(f.lookingForOptions, x, 8)">{{ x }}</button></div></fieldset>
          <label class="fld">What you’re building <input v-model="f.whatBuilding" maxlength="300" placeholder="Leave empty if nothing yet"></label>
          <div class="grid gap-4 sm:grid-cols-3">
            <label class="fld">Stage <select v-model="f.stage"><option value="">—</option><option v-for="(l, v) in STAGES" :key="v" :value="v">{{ l }}</option></select></label>
            <label class="fld">Role you need <select v-model="f.lookingForRole"><option value="">—</option><option v-for="r in ROLES_NEEDED" :key="r">{{ r }}</option></select></label>
            <label class="fld">Your time <select v-model="f.availability"><option value="">—</option><option v-for="a in AVAILABILITY" :key="a">{{ a }}</option></select></label>
          </div>
          <label class="fld">Anything else you’re looking for <input v-model="f.lookingFor" maxlength="300"></label>
          <label class="fld">Skills <input v-model="f.skills" placeholder="Comma separated, e.g. design, python, sales"></label>
          <fieldset><legend class="lbl">I can offer</legend>
            <div class="mt-2 flex flex-wrap gap-1.5"><button v-for="x in OFFER" :key="x" type="button" class="chip" :class="f.offeringOptions.includes(x) && 'chip-on'" @click="toggle(f.offeringOptions, x, 6)">{{ x }}</button></div>
            <input v-if="f.offeringOptions.length" v-model="f.offeringNote" maxlength="300" class="mt-2 w-full" placeholder="A short note, e.g. weekends only"></fieldset>
          <div class="grid gap-4 sm:grid-cols-2">
            <label class="fld">LinkedIn <input v-model="f.linkedinUrl" type="url" placeholder="https://"></label>
            <label class="fld">Website <input v-model="f.websiteUrl" type="url" placeholder="https://"></label>
          </div>
          <label class="flex items-center gap-2 text-sm"><input v-model="f.openToCoBuild" type="checkbox"> Open to co-building with other members</label>
          <label class="flex items-center gap-2 text-sm"><input v-model="f.leaderboardOptIn" type="checkbox"> Show me on the leaderboard</label>
          <div class="flex gap-2"><button class="btn btn-ink" :disabled="saving">{{ saving ? 'Saving…' : 'Save profile' }}</button><button type="button" class="btn btn-line" @click="editing = false">Cancel</button></div>
        </form>
      </div>
    </HubState>
  </div>
</template>
