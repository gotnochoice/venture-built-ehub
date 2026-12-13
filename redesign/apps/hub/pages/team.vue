<script setup lang="ts">
// Invited co-founders: finish a short setup (your role, what you bring, your time, equity talk, team rules), then see your project and team.
const toast = useToast()
const t = useHubData('cofounder-team', () => api('cofounder-team', { query: { ob: 1 } }).then(r => r.data), null as any)
const ob = computed(() => t.data.value?.ob)
const complete = computed(() => !!ob.value?.completed_at)
const f = reactive({ roleTitle: '', bring: '', hoursPerWeek: 10 as number | string, equityTalked: '', rulesAgreed: false })
const editing = ref(false); const busy = ref(false)
watch(() => t.data.value, () => {
  if (t.status.value !== 'ready') return
  const o = ob.value ?? {}
  Object.assign(f, { roleTitle: o.role_title ?? '', bring: o.bring ?? '', hoursPerWeek: o.hours_per_week ?? 10, equityTalked: typeof o.equity_talked === 'string' ? o.equity_talked : o.equity_agreed ? 'agreed' : '', rulesAgreed: !!o.rules_agreed_at })
  editing.value = !complete.value
}, { immediate: true })
const checks = computed(() => [
  ['Your role on the team', !!f.roleTitle.trim()], ['What you bring and your time', f.bring.trim().length >= 8 && +f.hoursPerWeek >= 1],
  ['Talked about equity', !!f.equityTalked], ['Agreed the team rules', f.rulesAgreed],
] as [string, boolean][])
async function save() {
  busy.value = true
  try { const r = await api('cofounder-team', { method: 'POST', body: { action: 'ob', ...f, hoursPerWeek: +f.hoursPerWeek } }); toast(r.completed ? "You're all set" : 'Saved. A few things are still missing.'); t.refresh() } catch (e: any) { toast(e.message) } finally { busy.value = false }
}
const root = ref<HTMLElement>(); useReveal(root, () => t.status.value)
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Your team" title="My team" lede="The project you were invited to, and the people you're building it with." />
    <HubState skeleton="list" :status="t.status.value" :error="t.error.value" :empty="!t.data.value" empty-text="This page is for invited co-founders." :rows="2" @retry="t.refresh()">
      <section data-r class="card mb-4 p-6">
        <div v-if="!editing" class="flex flex-wrap items-center gap-4"><span class="grid size-10 place-items-center rounded-2xl bg-brand"><HubIcon name="check" :size="18" /></span>
          <div class="flex-1"><p class="font-semibold">You are all set</p><p class="text-sm text-ink/55">{{ ob?.role_title }} · {{ ob?.hours_per_week }} hours a week</p></div>
          <button class="btn btn-sm btn-line" @click="editing = true">Change my answers</button></div>
        <template v-else>
          <h2 class="text-lg font-semibold">Get set up <span class="text-ink/40">(2 minutes)</span></h2>
          <ul class="mt-3 grid gap-1.5 sm:grid-cols-2"><li v-for="[l, ok] in checks" :key="l" class="flex items-center gap-2 text-sm"><span class="grid size-5 place-items-center rounded-full" :class="ok ? 'bg-brand' : 'bg-paper'"><HubIcon v-if="ok" name="check" :size="12" /></span>{{ l }}</li></ul>
          <form class="mt-5 grid gap-4" @submit.prevent="save">
            <div class="grid gap-4 sm:grid-cols-[1fr_160px]">
              <label class="fld">Your role<input v-model="f.roleTitle" maxlength="60" placeholder="e.g. Technical co-founder"></label>
              <label class="fld">Hours a week<input v-model="f.hoursPerWeek" type="number" min="1" max="100"></label>
            </div>
            <label class="fld">What you bring<textarea v-model="f.bring" rows="2" maxlength="300" placeholder="Skills, experience, contacts" /></label>
            <fieldset><legend class="lbl">Have you talked about equity?</legend>
              <div class="mt-2 flex flex-wrap gap-1.5"><button v-for="[k, l] in [['agreed', 'Yes, we agreed'], ['discussed', 'We talked, not agreed yet'], ['not_yet', 'Not yet']]" :key="k" type="button" class="chip" :class="f.equityTalked === k && 'chip-on'" @click="f.equityTalked = k">{{ l }}</button></div></fieldset>
            <label class="flex items-start gap-2 text-sm"><input v-model="f.rulesAgreed" type="checkbox" class="mt-0.5"> I agree to the team rules: show up, be honest about time, and talk before you leave.</label>
            <button class="btn btn-ink w-fit" :disabled="busy">{{ busy ? 'Saving…' : 'Save' }}</button>
          </form>
        </template>
      </section>

      <p v-if="!t.data.value.projects?.length" class="card p-8 text-center text-ink/55">Your project will show here.</p>
      <article v-for="p in t.data.value.projects" :key="p.id" data-r class="card mb-3 p-6">
        <p class="lbl">Project</p><h2 class="mt-1 text-xl font-semibold">{{ p.name }}</h2><p class="mt-1 text-ink/65">{{ p.summary }}</p>
        <p class="lbl mt-5">Team</p>
        <div class="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <NuxtLink v-for="m in p.team" :key="m.id" :to="`/members/${m.id}`" class="flex items-center gap-3 rounded-2xl bg-paper p-3 transition hover:bg-mint/40">
            <HubAvatar :initials="initialsOf(fullName(m))" :hue="hueOf(m.id)" size="sm" /><span class="min-w-0"><span class="block truncate text-sm font-medium">{{ fullName(m) }}</span><span class="block text-xs text-ink/50">{{ m.role || (m.id === p.owner_id ? 'Founder' : 'Team') }}</span></span>
          </NuxtLink>
        </div>
        <NuxtLink to="/messages" class="btn btn-sm btn-ink mt-5">Message your team</NuxtLink>
      </article>
    </HubState>
  </div>
</template>
