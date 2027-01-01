<script setup lang="ts">
const toast = useToast()
const state = useHubData('buddy', () => api('buddies').then(r => r.data), null as any)
const root = ref<HTMLElement>(); useReveal(root, () => state.status.value)

const busy = ref(false)
async function optin(on: boolean) {
  busy.value = true
  try {
    const r = await api('buddies', { method: 'POST', body: { action: 'optin', on } })
    if (r.paired) toast(`Matched with ${[r.partner.first_name, r.partner.last_name].filter(Boolean).join(' ')}!`)
    else if (on) toast('You\'re in the queue — you\'ll be paired as soon as a buddy is available')
    else toast('Buddy matching off')
    await state.refresh()
  } catch (e: any) { toast(e.message) } finally { busy.value = false }
}
const nudgeBusy = ref(false)
async function nudge() {
  nudgeBusy.value = true
  try { await api('buddies', { method: 'POST', body: { action: 'nudge' } }); toast('Nudged — they\'ll hear about it') }
  catch (e: any) { toast(e.message) } finally { nudgeBusy.value = false }
}
async function end() {
  busy.value = true
  try { await api('buddies', { method: 'POST', body: { action: 'end' } }); toast('Pairing ended — both of you go back to the queue'); await state.refresh() }
  catch (e: any) { toast(e.message) } finally { busy.value = false }
}
const pairs = computed(() => {
  const s = state.data.value
  if (!s || !s.optedIn) return 'none'
  return s.paired ? 'active' : 'queued'
})
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Accountability" title="Nobody builds alone" lede="Pick a buddy, keep each other moving — modules, videos, tasks. The Hub watches the same progress you do." />
    <HubState :status="state.status.value" :error="state.error.value" :rows="3" @retry="state.refresh()">

      <!-- Not opted in: the ask -->
      <section v-if="pairs === 'none'" data-r class="mx-auto max-w-2xl rounded-[22px] bg-brand p-6 md:p-8">
        <div class="bg-grid pointer-events-none absolute inset-0 opacity-0" aria-hidden="true" />
        <h2 class="text-2xl font-medium tracking-tight md:text-[30px]">Will you keep a buddy accountable — and be kept?</h2>
        <p class="mt-3 max-w-[46ch] text-[15px] text-ink/70">Say yes and the Hub pairs you with a member working on similar things. You both get a page where each other's progress is visible: modules completed, lessons watched, tasks handed in, days active. A nudge is one tap.</p>
        <div class="mt-6 flex flex-wrap gap-3">
          <button class="btn btn-ink" :disabled="busy" @click="optin(true)">Yes — pair me up</button>
          <button class="btn btn-line" :disabled="busy" @click="optin(false)">Not now</button>
        </div>
        <p class="mt-4 text-xs text-ink/60">Paired inside your chapter, by what you're working on and how far along you are. You can end a pairing any time.</p>
      </section>

      <!-- Opted in, waiting for the match -->
      <section v-else-if="pairs === 'queued'" data-r class="mx-auto max-w-2xl rounded-[22px] bg-paper p-6 md:p-8 shadow-[0_0_0_1px_rgb(10_31_20/.07)]">
        <p class="label-mono text-ink/45">Buddy matching</p>
        <h2 class="mt-2 text-2xl font-medium tracking-tight">You're in the queue <span class="font-hand text-brand">— we're looking.</span></h2>
        <p class="mt-2 text-sm text-ink/60">You'll be paired with the next member whose profile fits yours. It usually fills within a week as others opt in; you can change your mind any time.</p>
        <button class="btn btn-sm btn-line mt-5" :disabled="busy" @click="optin(false)">Turn buddy matching off</button>
      </section>

      <!-- Paired: the two of you, same measures, one page -->
      <section v-else-if="state.data.value?.paired" data-r class="mx-auto max-w-3xl">
        <div class="card flex flex-wrap items-center gap-4 p-5">
          <HubAvatar :initials="initialsOf([state.data.value.paired.partner.first_name, state.data.value.paired.partner.last_name].filter(Boolean).join(' '))" :hue="hueOf(state.data.value.paired.partner.id)" :src="state.data.value.paired.partner.profile_image_url" size="lg" />
          <div class="min-w-0 flex-1">
            <p class="font-semibold">{{ [state.data.value.paired.partner.first_name, state.data.value.paired.partner.last_name].filter(Boolean).join(' ') }} <span class="font-hand text-brand text-[1.35rem]"> · your buddy</span></p>
            <p class="text-sm text-ink/55">Paired {{ new Date(state.data.value.paired.since).toLocaleDateString() }}{{ state.data.value.paired.partner.stage ? ` · working on ${state.data.value.paired.partner.stage}` : '' }} · last seen {{ ago(state.data.value.paired.partner.last_seen_at) }}</p>
          </div>
          <button class="btn btn-brand shrink-0" :disabled="nudgeBusy" @click="nudge()"><HubIcon name="bell" :size="15" /> Nudge</button>
        </div>

        <div class="mt-4 grid gap-3 sm:grid-cols-2">
          <div class="card p-5">
            <p class="label-mono text-ink/45">You</p>
            <ul class="mt-3 grid gap-2 text-sm">
              <li class="flex justify-between"><span>Learning modules completed</span><b class="font-mono">{{ state.data.value.paired.myProgress.modulesCount }}</b></li>
              <li class="flex justify-between"><span>Lessons &amp; videos marked done</span><b class="font-mono">{{ state.data.value.paired.myProgress.lessons }}</b></li>
              <li class="flex justify-between"><span>Tasks handed in or submitted</span><b class="font-mono">{{ state.data.value.paired.myProgress.submissions }}</b></li>
              <li class="flex justify-between"><span>Active days, last 7</span><b class="font-mono">{{ state.data.value.paired.myProgress.activeDays }}</b></li>
            </ul>
          </div>
          <div class="card p-5">
            <p class="label-mono text-ink/45">Your buddy</p>
            <ul class="mt-3 grid gap-2 text-sm">
              <li class="flex justify-between"><span>Learning modules completed</span><b class="font-mono text-deep">{{ state.data.value.paired.partnerProgress.modulesCount }}</b></li>
              <li class="flex justify-between"><span>Lessons &amp; videos marked done</span><b class="font-mono text-deep">{{ state.data.value.paired.partnerProgress.lessons }}</b></li>
              <li class="flex justify-between"><span>Tasks handed in or submitted</span><b class="font-mono text-deep">{{ state.data.value.paired.partnerProgress.submissions }}</b></li>
              <li class="flex justify-between"><span>Active days, last 7</span><b class="font-mono text-deep">{{ state.data.value.paired.partnerProgress.activeDays }}</b></li>
            </ul>
          </div>
        </div>
        <p class="mt-4 text-center text-xs text-ink/45">The numbers update as you both work — no self-reporting to keep honest about.</p>
        <div class="mt-4 text-center"><button class="btn btn-sm btn-line text-ink/55" :disabled="busy" @click="end()">End this pairing</button></div>
      </section>
    </HubState>
  </div>
</template>
