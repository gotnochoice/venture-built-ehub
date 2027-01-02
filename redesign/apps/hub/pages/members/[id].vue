<script setup lang="ts">
import { STAGES } from '~/data/profile'
// A member's profile, as anyone in the Hub sees it. Private profiles show only the name.
const route = useRoute(); const toast = useToast()
const id = computed(() => route.params.id as string)
const v = useHubData(`member-${id.value}`, () => api('profile', { query: { userId: id.value, view: 1 } }).then(r => r.data ?? r), null as any)
const u = computed(() => v.data.value?.user ?? {}); const p = computed(() => v.data.value?.profile ?? {}); const a = computed(() => v.data.value?.activity ?? {})
const name = computed(() => fullName(u.value) || 'Member')
const sheet = ref<'' | 'connect' | 'report'>(''); const note = ref(''); const reason = ref('spam'); const busy = ref(false)
async function connect() { busy.value = true; try { await api('connections', { method: 'POST', body: { recipientId: id.value, message: note.value.trim() || undefined } }); toast(`Request sent to ${u.value.first_name}`); sheet.value = '' } catch (e: any) { toast(e.message) } finally { busy.value = false } }
async function report() { busy.value = true; try { await api('reports', { method: 'POST', body: { targetUserId: id.value, kind: 'profile', reason: reason.value, details: note.value.trim() || undefined } }); toast('Thanks. The team will look at it.'); sheet.value = '' } catch (e: any) { toast(e.message) } finally { busy.value = false } }
async function block() {
  if (!confirm(`Block ${u.value.first_name}? They won't be able to message you or send requests. You can undo this in Settings.`)) return
  try { await api('privacy', { method: 'POST', body: { action: 'block', userId: id.value } }); toast('Blocked'); navigateTo('/directory') } catch (e: any) { toast(e.message) }
}
const root = ref<HTMLElement>(); useReveal(root, () => v.status.value)
</script>

<template>
  <div ref="root">
    <HubState skeleton="detail" :status="v.status.value" :error="v.error.value" :rows="2" @retry="v.refresh()">
      <NuxtLink to="/directory" class="mb-4 inline-flex text-sm text-ink/55 hover:text-ink">← Member directory</NuxtLink>
      <div class="grid gap-4 lg:grid-cols-[320px_1fr]">
        <aside data-r class="card h-fit p-6 text-center">
          <div class="mx-auto w-fit"><HubAvatar :initials="initialsOf(name)" :src="p.profile_image_url" :hue="hueOf(name)" size="lg" /></div>
          <h1 class="mt-3 text-xl font-semibold">{{ name }}</h1>
          <p class="text-sm text-ink/55">{{ roleLabel(u.role) }}<span v-if="u.chapter_name"> · {{ u.chapter_name }}</span></p>
          <p v-if="p.department || p.year_level" class="text-sm text-ink/55">{{ [p.department, p.year_level].filter(Boolean).join(' · ') }}</p>
          <div v-if="v.data.value?.isSelf" class="mt-4"><NuxtLink to="/profile" class="btn btn-sm btn-ink w-full">Edit profile</NuxtLink></div>
          <div v-else class="mt-4 grid gap-2">
            <button class="btn btn-sm btn-ink w-full" @click="sheet = 'connect'; note = ''">Connect</button>
            <div class="flex gap-2"><button class="btn btn-sm btn-line flex-1" @click="sheet = 'report'; note = ''">Report</button><button class="btn btn-sm btn-line flex-1" @click="block">Block</button></div>
          </div>
          <div v-if="!v.data.value?.limited" class="mt-5 grid grid-cols-3 gap-2 text-center">
            <div class="rounded-2xl bg-paper p-2"><p class="text-lg font-semibold">{{ a.modulesDone ?? 0 }}</p><p class="text-[11px] text-ink/50">Modules</p></div>
            <div class="rounded-2xl bg-paper p-2"><p class="text-lg font-semibold">{{ a.sessionsAttended ?? 0 }}</p><p class="text-[11px] text-ink/50">Sessions</p></div>
            <div class="rounded-2xl bg-paper p-2"><p class="text-lg font-semibold">{{ a.journeyEntries ?? 0 }}</p><p class="text-[11px] text-ink/50">Journey</p></div>
          </div>
        </aside>

        <section v-if="v.data.value?.limited" data-r class="card p-6"><p class="text-ink/60">{{ u.first_name }} keeps their profile private.</p></section>
        <section v-else data-r class="card grid gap-5 p-6">
          <p class="whitespace-pre-line text-ink/75">{{ p.bio || 'No bio yet.' }}</p>
          <div v-if="p.what_building"><p class="lbl">Building</p><p>{{ p.what_building }} <span v-if="p.stage" class="chip ml-1">{{ STAGES[p.stage] ?? p.stage }}</span></p></div>
          <div v-if="p.looking_for_role || p.looking_for"><p class="lbl">Looking for</p><p>{{ [p.looking_for_role, p.availability].filter(Boolean).join(' · ') }}</p><p v-if="p.looking_for" class="text-sm text-ink/60">{{ p.looking_for }}</p></div>
          <template v-for="[label, list] in [['Interests', p.interests], ['Skills', p.skills], ['Here for', p.looking_for_options], ['Can offer', p.offering_options]]" :key="label as string">
            <div v-if="(list as string[])?.length"><p class="lbl">{{ label }}</p><div class="mt-1.5 flex flex-wrap gap-1.5"><span v-for="x in list as string[]" :key="x" class="chip">{{ x }}</span></div></div>
          </template>
          <div v-if="v.data.value?.badges?.length"><p class="lbl">Badges</p><div class="mt-1.5 flex flex-wrap gap-1.5"><span v-for="b in v.data.value.badges" :key="b.key ?? b.title ?? b" class="chip bg-mint" :title="b.desc ?? b.how ?? ''">{{ typeof b === 'string' ? b : (b.title ?? b.label ?? b.name ?? '') }}</span></div></div>
          <div v-if="v.data.value?.projects?.length"><p class="lbl">Projects</p>
            <div class="mt-2 grid gap-2 sm:grid-cols-2"><div v-for="pr in v.data.value.projects" :key="pr.id" class="rounded-2xl bg-paper p-4"><p class="font-medium">{{ pr.name }}</p><p class="text-sm text-ink/60">{{ pr.summary }}</p></div></div></div>
          <div v-if="a.recentJourney?.length"><p class="lbl">Recent journey</p>
            <ul class="mt-2 grid gap-2"><li v-for="(j, i) in a.recentJourney" :key="i" class="rounded-2xl bg-paper p-3 text-sm">{{ j.body }} <span class="text-ink/40">· {{ fmtDate(j.created_at) }}</span></li></ul></div>
          <div class="flex gap-3 text-sm"><a v-if="p.linkedin_url" :href="p.linkedin_url" target="_blank" rel="noopener" class="underline">LinkedIn</a><a v-if="p.website_url" :href="p.website_url" target="_blank" rel="noopener" class="underline">Website</a></div>
        </section>
      </div>
    </HubState>

    <HubModal :model-value="!!sheet" :title="sheet === 'connect' ? `Connect with ${u.first_name}` : `Report ${u.first_name}`" @update:model-value="v => !v && (sheet = '')">
      <form v-if="sheet === 'connect'" class="grid gap-3" @submit.prevent="connect">
        <label class="fld">Add a note <span class="text-ink/40">(optional)</span><textarea v-model="note" rows="3" maxlength="300" placeholder="Say why you'd like to connect" /></label>
        <button class="btn btn-ink" :disabled="busy">Send request</button>
      </form>
      <form v-else class="grid gap-3" @submit.prevent="report">
        <label class="fld">What's wrong<select v-model="reason"><option value="spam">Spam or scam</option><option value="harassment">Harassment</option><option value="impersonation">Pretending to be someone</option><option value="safety">I feel unsafe</option><option value="inappropriate">Inappropriate content</option><option value="other">Something else</option></select></label>
        <label class="fld">Details <span class="text-ink/40">(optional)</span><textarea v-model="note" rows="3" maxlength="1000" /></label>
        <button class="btn btn-ink" :disabled="busy">Send report</button>
      </form>
    </HubModal>
  </div>
</template>
