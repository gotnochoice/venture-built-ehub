<script setup lang="ts">
const toast = useToast()
const partner = useHubData('buddy', () => api('buddies').then(r => r.data), null as any)
const root = ref<HTMLElement>(); useReveal(root, () => partner.status.value)

const busy = ref(false)
// Freshly matched members may not be in the page data yet (a refresh race), so the
// celebrate response itself keeps the pairing on screen.
const fresh = ref<any>(null)
const ask = ref<'undecided' | 'searching' | 'off'>('undecided')
const paired = computed(() => partner.data.value?.paired ?? (fresh.value ? { partner: fresh.value } : null))
// The view follows the SERVER, never the session cache: hub data loads once per session,
// so a stale "not paired yet" snapshot from yesterday must never reshown the ask. Any
// pairing on file wins, then the queue, then the local ask (used only for what they
// decided within this visit). Returning to the page always re-asks the server.
const view = computed(() => {
  if (paired.value) return 'paired'
  if (fresh.value) return 'searching'
  if (partner.data.value?.optedIn) return ask.value === 'off' ? 'off' : 'searching'
  return ask.value === 'off' ? 'off' : 'undecided'
})
onMounted(async () => {
  try { await partner.refresh() } catch { /* the page renders from cache when offline */ }
})

async function optin(on: boolean) {
  busy.value = true
  try {
    const r = await api('buddies', { method: 'POST', body: { action: 'optin', on } })
    if (r.paired) {
      const nameP = [r.partner?.first_name, r.partner?.last_name].filter(Boolean).join(' ') || 'a member'
      fresh.value = r.partner
      useCelebrate().show({ icon: '🤝', title: 'You’re paired', text: `${nameP} is keeping you on track — and you them. Your scoreboards now live side by side on this page, and you can message each other from here.`, to: '/buddy', cta: 'Open the buddy page' })
      try { await partner.refresh() } catch { /* the fresh partner stays on screen either way */ }
    } else if (on) {
      toast('You’re in the queue — you’ll be paired the moment a fit opens up')
    } else {
      toast('Buddy matching off')
      await partner.refresh()
    }
  } catch (e: any) { toast(e.message) } finally { busy.value = false }
}
const nudgeBusy = ref(false)
async function nudge() {
  nudgeBusy.value = true
  try { await api('buddies', { method: 'POST', body: { action: 'nudge' } }); toast('Nudged — they’ll hear about it') }
  catch (e: any) { toast(e.message) } finally { nudgeBusy.value = false }
}
async function end() {
  busy.value = true
  try { await api('buddies', { method: 'POST', body: { action: 'end' } }); fresh.value = null; toast('Pairing ended — both of you go back to the queue'); await partner.refresh() }
  catch (e: any) { toast(e.message) } finally { busy.value = false }
}
const P = computed(() => {
  const p = paired.value
  if (!p) return null
  return {
    id: p.partner?.id ?? p.partner?.user_id ?? '',
    name: [p.partner?.first_name, (p.partner?.last_name ?? null)].filter(Boolean).join(' ') || 'your buddy',
    since: p.since ?? null, stage: p.partner?.stage ?? '', lastSeen: p.partner?.last_seen_at ?? null,
    image: p.partner?.profile_image_url ?? null,
    theirs: p.partnerProgress ?? null, mine: p.myProgress ?? null, nudges: p.nudges ?? null,
    conn: p.connectionStatus ?? null,
  }
})
// Buddies talk directly once paired - pairing accepts the connection between them; older
// pairs predating that connect with one tap here (declined stays declined).
const connectBusy = ref(false)
async function connect() {
  connectBusy.value = true
  try {
    await api('connections', { method: 'POST', body: { recipientId: P.value.id, message: 'From your accountability buddy — open the line so we can check in.' } })
    toast('Connect request sent — messaging opens when they accept')
    await partner.refresh()
  } catch (e: any) { toast(e.message) } finally { connectBusy.value = false }
}
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Accountability" title="Nobody builds alone" lede="Pick a buddy, keep each other moving — modules, videos, tasks. The Hub watches the same progress you do." />
    <HubState :status="partner.status.value" :error="partner.error.value" :rows="3" @retry="partner.refresh()">

      <!-- 1. The ask -->
      <section v-if="view === 'undecided'" data-r class="mx-auto max-w-2xl rounded-[22px] bg-brand p-6 md:p-8">
        <h2 class="text-2xl font-medium tracking-tight md:text-[30px]">Will you keep a buddy accountable — and be kept?</h2>
        <p class="mt-3 max-w-[46ch] text-[15px] text-ink/70">Say yes and the Hub pairs you with a member working on similar things. You both get a page where each other's progress is visible: modules completed, lessons watched, tasks handed in, days active — and you can message each other from here.</p>
        <div class="mt-6 flex flex-wrap gap-3">
          <button class="btn btn-ink" :disabled="busy" @click="optin(true)">Yes — pair me up</button>
          <button class="btn btn-line" :disabled="busy" @click="optin(false)">Not now</button>
        </div>
        <p class="mt-4 text-xs text-ink/60">Paired inside your chapter, by what you're working on and how far along you are. You can end a pairing any time.</p>
      </section>

      <!-- 2. Searching: visible, honest queue with the steps -->
      <section v-else-if="view === 'searching'" data-r class="mx-auto max-w-2xl rounded-[22px] bg-white p-6 md:p-8 shadow-[0_0_0_1px_rgb(10_31_20/.07)]">
        <div class="flex items-center gap-3">
          <span class="relative grid size-3 place-items-center">
            <span class="absolute size-3 animate-ping rounded-full bg-brand opacity-60" aria-hidden="true"></span>
            <span class="size-2 rounded-full bg-brand"></span>
          </span>
          <h2 class="text-xl font-medium tracking-tight">Finding your buddy…</h2>
        </div>
        <ol class="mt-5 grid gap-3 text-sm">
          <li class="flex items-center gap-3 text-ink/70"><span class="grid size-6 shrink-0 place-items-center rounded-full bg-brand text-ink"><HubIcon name="check" :size="12" /></span> You said yes to keeping each other accountable</li>
          <li class="flex items-center gap-3"><span class="grid size-6 shrink-0 place-items-center rounded-full bg-paper font-mono text-[10px] text-ink/50">2</span> <span><b class="font-semibold">Matching is live</b> — we scan your chapter for the member whose stage, interests and progress sit closest to yours <span class="text-ink/40">· usually fills within a week as members opt in</span></span></li>
          <li class="flex items-center gap-3 text-ink/45"><span class="grid size-6 shrink-0 place-items-center rounded-full bg-paper font-mono text-[10px]">3</span> You get matched, meet on this page, and the nudges begin</li>
        </ol>
        <p class="mt-5 text-xs text-ink/50">Want it faster? The next person who taps “pair me up” with a fitting profile gets matched to you instantly — both of you hear it at once.</p>
        <button class="btn btn-sm btn-line mt-5" :disabled="busy" @click="optin(false)">Turn buddy matching off</button>
      </section>

      <!-- 3. Paired: partner identity, the chat hand-off, both scoreboards -->
      <section v-else-if="P" data-r class="mx-auto max-w-3xl">
        <div class="card flex flex-wrap items-center gap-4 p-5">
          <HubAvatar :initials="initialsOf(P.name)" :hue="hueOf(P.id)" :src="P.image" size="lg" />
          <div class="min-w-0 flex-1">
            <p class="font-semibold">{{ P.name }} <span class="font-hand text-[1.35rem] text-brand"> · your buddy</span></p>
            <p class="text-sm text-ink/55">{{ P.since ? `Paired ${new Date(P.since).toLocaleDateString()}` : 'Paired' }}{{ P.stage ? ` · working on ${P.stage}` : '' }}{{ P.lastSeen ? ` · last seen ${ago(P.lastSeen)}` : '' }}</p>
          </div>
          <div class="flex gap-2">
            <button v-if="!P.conn || P.conn === 'declined'" class="btn btn-sm btn-brand" :disabled="connectBusy" @click="connect()"><HubIcon name="handshake" :size="15" /> Connect</button>
            <span v-else-if="P.conn === 'pending'" class="chip" style="align-self:center">Connect pending — messaging opens when they accept</span>
            <NuxtLink v-if="P.conn === 'accepted'" class="btn btn-sm btn-brand" :to="`/messages?with=${P.id}`"><HubIcon name="chat" :size="15" /> Message</NuxtLink>
            <button class="btn btn-sm btn-ink" :disabled="nudgeBusy" @click="nudge()"><HubIcon name="bell" :size="15" /> Nudge</button>
          </div>
        </div>

        <div class="mt-4 grid gap-3 sm:grid-cols-2">
          <div class="card p-5">
            <p class="label-mono text-ink/45">You</p>
            <ul class="mt-3 grid gap-2 text-sm">
              <li class="flex justify-between"><span>Learning modules completed</span><b class="font-mono">{{ P.mine?.modulesCount ?? 0 }}</b></li>
              <li class="flex justify-between"><span>Lessons &amp; videos marked done</span><b class="font-mono">{{ P.mine?.lessons ?? 0 }}</b></li>
              <li class="flex justify-between"><span>Tasks handed in or submitted</span><b class="font-mono">{{ P.mine?.submissions ?? 0 }}</b></li>
              <li class="flex justify-between"><span>Active days, last 7</span><b class="font-mono">{{ P.mine?.activeDays ?? 0 }}</b></li>
            </ul>
          </div>
          <div class="card p-5">
            <p class="label-mono text-ink/45">{{ P.name }}</p>
            <ul class="mt-3 grid gap-2 text-sm">
              <li class="flex justify-between"><span>Learning modules completed</span><b class="font-mono text-deep">{{ P.theirs?.modulesCount ?? 0 }}</b></li>
              <li class="flex justify-between"><span>Lessons &amp; videos marked done</span><b class="font-mono text-deep">{{ P.theirs?.lessons ?? 0 }}</b></li>
              <li class="flex justify-between"><span>Tasks handed in or submitted</span><b class="font-mono text-deep">{{ P.theirs?.submissions ?? 0 }}</b></li>
              <li class="flex justify-between"><span>Active days, last 7</span><b class="font-mono text-deep">{{ P.theirs?.activeDays ?? 0 }}</b></li>
            </ul>
          </div>
        </div>
        <p class="mt-4 text-center text-xs text-ink/45">The numbers update as you both work — nothing to self-report, nothing to hide behind.</p>
        <div class="mt-4 text-center"><button class="btn btn-sm btn-line text-ink/55" :disabled="busy" @click="end()">End this pairing</button></div>
      </section>

      <!-- Off: they said not now, one respectful line -->
      <section v-else data-r class="mx-auto max-w-2xl rounded-[22px] bg-paper p-6 md:p-8 shadow-[0_0_0_1px_rgb(10_31_20/.07)]">
        <h2 class="text-xl font-medium tracking-tight">Buddy matching is off for now</h2>
        <p class="mt-2 max-w-[46ch] text-sm text-ink/55">Whenever you change your mind, one tap below pairs you with a member working on similar things — or the page will offer it again when it matters.</p>
        <button class="btn btn-sm btn-ink mt-5" :disabled="busy" @click="optin(true)">Pair me up</button>
      </section>
    </HubState>
  </div>
</template>
