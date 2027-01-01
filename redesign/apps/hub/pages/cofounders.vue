<script setup lang="ts">
const toast = useToast()
const cf = useHubData('cofounders', () => api('cofounders').then(r => r.data), [] as any[])
const ROLES = ['technical', 'sales', 'design', 'product', 'operations', 'marketing', 'finance', 'other']
const STAGE: Record<string, string> = { idea: 'Idea', building: 'Building', launched: 'Launched' }
const COMMIT: Record<string, string> = { side: 'Side project', part_time: 'Part-time', full_time: 'Full-time' }
const need = ref('all')
const chips = computed(() => [{ value: 'all', label: 'All', n: cf.data.value.length }, ...ROLES.map(r => ({ value: r, label: r[0].toUpperCase() + r.slice(1), n: cf.data.value.filter((p: any) => p.looking_for?.includes(r)).length })).filter(c => c.n)])
const q = ref('')
const list = computed(() => cf.data.value.filter((p: any) => (need.value === 'all' || p.looking_for?.includes(need.value)) && (!q.value || `${p.headline} ${p.idea}`.toLowerCase().includes(q.value.toLowerCase()))))
const root = ref<HTMLElement>(); useReveal(root, () => cf.status.value)
const posting = ref(false)
const form = reactive({ headline: '', idea: '', stage: 'idea', lookingFor: [] as string[], iBring: '', commitment: 'part_time' })
async function post() {
  if (!form.lookingFor.length) return toast('Pick at least one role you need')
  try { await api('cofounders', { method: 'POST', body: { ...form } }); posting.value = false; toast('Posted'); Object.assign(form, { headline: '', idea: '', iBring: '', lookingFor: [] }); cf.refresh() } catch (e: any) { toast(e.message) }
}
const asking = ref<any>(null); const msg = ref('')
async function interest() {
  try { await api('cofounders', { method: 'POST', body: { action: 'interest', id: asking.value.id, message: msg.value.trim() || undefined } }); toast(`${asking.value.first_name} will see you’re interested`); asking.value = null; msg.value = ''; cf.refresh() } catch (e: any) { toast(e.message) }
}
async function withdraw(p: any) { try { await api('cofounders', { method: 'POST', body: { action: 'withdraw', id: p.id } }); toast('Taken down'); cf.refresh() } catch (e: any) { toast(e.message) } }

// Recommended for you: the matching engine's suggestions, from your open-to-co-build profile.
const matches = useHubData('cofounder-matches', () => api('matches').then(r => r.data), null as any)
const sentTo = ref<string[]>([])
const whyLine = (m: any) => (m.reasons || []).join(' · ')
async function connect(m: any) {
  try {
    await api('connections', { method: 'POST', body: { recipientId: m.peer_id, message: 'Suggested by the Hub — let\'s build together.' } })
    sentTo.value.push(m.peer_id); toast('Connect request sent')
  } catch (e: any) { toast(e.message) }
}
async function optin(on: boolean) {
  try { await api('matches', { method: 'POST', body: { action: 'optin', on } }); matches.refresh(); toast(on ? 'We\'ll tell you about new matches by email' : 'Match emails off') }
  catch (e: any) { toast(e.message) }
}
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Find a co-founder" title="Looking for someone to build with?" lede="Post what you’re building and who you need. Members raise a hand; you decide who to talk to.">
      <button class="btn btn-ink" @click="posting = true"><HubIcon name="plus" :size="16" /> Post a request</button>
    </HubHead>
    <HubFilterBar v-model:q="q" v-model:active="need" :chips="chips" placeholder="Search ideas" :count="list.length" noun="requests" />

    <!-- Recommended for you (the matching engine): a prompt when the profile says nothing about intent. -->
    <section v-if="matches.data.value && !matches.data.value.me?.hasIntent" data-r class="mb-5 flex flex-wrap items-center gap-4 rounded-[22px] bg-sand p-5">
      <span class="grid size-11 shrink-0 place-items-center rounded-2xl bg-white/70 font-mono text-sm">%</span>
      <span class="min-w-0 flex-1"><span class="block font-semibold">Tell the Hub what you're building and what you need</span>
        <span class="block text-sm text-ink/60">Fill in what you're working on, what you offer, and that you're open to co-building — the matching engine then suggests members who fit.</span></span>
      <NuxtLink to="/profile" class="btn btn-sm btn-ink">Update my profile</NuxtLink>
    </section>
    <section v-else-if="matches.data.value?.me" data-r class="mb-8">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-baseline gap-3"><h2 class="text-lg font-medium">Recommended for you</h2><span class="label-mono text-ink/45">from your profile's open-to-co-build answers</span></div>
        <button class="chip transition hover:bg-mint" :class="matches.data.value.me?.wantsEmail && 'chip-on'" @click="optin(!matches.data.value.me?.wantsEmail)">
          <HubIcon name="bell" :size="13" /> {{ matches.data.value.me?.wantsEmail ? 'Match emails on' : 'Email me new matches' }}
        </button>
      </div>
      <div v-if="matches.data.value.data?.length" class="mt-3 grid gap-3 lg:grid-cols-3">
        <article v-for="m in matches.data.value.data" :key="m.peer_id" data-r class="card flex flex-col gap-3 p-5">
          <div class="flex items-center gap-3">
            <HubAvatar :initials="initialsOf([m.first_name, m.last_name].filter(Boolean).join(' '))" :hue="hueOf(m.peer_id)" :src="m.profile_image_url" size="lg" />
            <div class="min-w-0 flex-1"><p class="truncate font-medium">{{ [m.first_name, m.last_name].filter(Boolean).join(' ') }}</p><p class="text-xs text-ink/50">{{ m.what_building ? m.what_building : STAGE[m.stage] ?? m.stage }}</p></div>
            <span class="chip" :class="m.score >= 60 ? 'bg-brand' : 'bg-mint'">{{ Math.round(m.score) }}% match</span>
          </div>
          <p v-if="whyLine(m)" class="text-sm text-ink/60">{{ whyLine(m) }}</p>
          <div class="mt-auto flex items-center gap-2">
            <button v-if="!sentTo.includes(m.peer_id)" class="btn btn-sm btn-ink" @click="connect(m)">Connect</button>
            <span v-else class="chip bg-mint">Request sent</span>
            <span v-if="m.open_to_co_build" class="chip bg-paper">Open to co-building</span>
          </div>
        </article>
      </div>
      <p v-else class="mt-3 text-sm text-ink/55">No suggestions yet — they appear as members fill in what they're building and what they need. The email switch above stays on either way.</p>
    </section>

    <HubState :status="cf.status.value" :error="cf.error.value" :empty="!list.length" empty-text="No requests yet. Be the first to post one." @retry="cf.refresh()">
      <div class="grid gap-3 lg:grid-cols-2">
        <article v-for="p in list" :key="p.id" data-r class="card flex flex-col p-6">
          <div class="flex items-center gap-3">
            <HubAvatar :initials="initialsOf(fullName(p))" :hue="hueOf(p.user_id)" />
            <div class="min-w-0 flex-1"><p class="font-medium">{{ fullName(p) }}<span v-if="trackTag(p.poster_role)" class="ml-1.5 inline-block rounded-full px-2 py-px align-middle text-[10px] font-semibold uppercase tracking-wide" :class="trackTag(p.poster_role)!.cls">{{ trackTag(p.poster_role)!.label }}</span></p><p class="text-xs text-ink/50">{{ STAGE[p.stage] ?? p.stage }} · {{ COMMIT[p.commitment] ?? p.commitment }}</p></div>
            <span v-if="p.mine" class="chip bg-sand">Yours</span>
          </div>
          <h2 class="mt-4 text-xl font-semibold leading-snug tracking-tight">{{ p.headline }}</h2>
          <p class="mt-2 flex-1 text-sm text-ink/60">{{ p.idea }}</p>
          <p v-if="p.i_bring" class="mt-3 rounded-xl bg-paper p-3 text-sm"><span class="label-mono mr-2 text-ink/45">Brings</span>{{ p.i_bring }}</p>
          <div class="mt-3 flex flex-wrap gap-1.5"><span class="label-mono self-center text-ink/45">Needs</span><span v-for="r in p.looking_for" :key="r" class="chip bg-mint capitalize">{{ r }}</span></div>
          <div class="mt-4 flex items-center gap-3">
            <template v-if="p.mine">
              <span class="text-sm text-ink/55">{{ p.interest_count }} interested</span>
              <button class="btn btn-sm btn-line ml-auto" @click="withdraw(p)">Take down</button>
            </template>
            <button v-else-if="p.i_am_interested" class="btn btn-sm btn-brand" disabled>Interested ✓</button>
            <button v-else class="btn btn-sm btn-ink" @click="asking = p">I’m interested</button>
          </div>
          <ul v-if="p.mine && p.interested?.length" class="mt-3 space-y-1 border-t border-ink/[.07] pt-3 text-sm">
            <li v-for="i in p.interested" :key="i.userId ?? i.user_id"><span class="font-medium">{{ i.name ?? fullName(i) }}</span><span v-if="i.message" class="text-ink/55"> · “{{ i.message }}”</span></li>
          </ul>
        </article>
      </div>
    </HubState>
    <HubModal v-model="posting" title="Post a co-founder request">
      <form class="space-y-3" @submit.prevent="post">
        <input v-model="form.headline" required maxlength="120" class="field" placeholder="Headline, e.g. Looking for a technical co-founder for a pharmacy app">
        <textarea v-model="form.idea" required rows="3" class="field resize-none" placeholder="What are you building, and for whom?" />
        <div><p class="label-mono mb-2 text-ink/50">Who you need</p><div class="flex flex-wrap gap-1.5">
          <label v-for="r in ROLES" :key="r" class="chip cursor-pointer capitalize" :class="form.lookingFor.includes(r) ? 'bg-brand' : 'bg-paper'"><input v-model="form.lookingFor" type="checkbox" :value="r" class="sr-only">{{ r }}</label>
        </div></div>
        <input v-model="form.iBring" class="field" placeholder="What you bring">
        <div class="grid grid-cols-2 gap-2">
          <select v-model="form.stage" class="field"><option v-for="(l, v) in STAGE" :key="v" :value="v">{{ l }}</option></select>
          <select v-model="form.commitment" class="field"><option v-for="(l, v) in COMMIT" :key="v" :value="v">{{ l }}</option></select>
        </div>
        <button class="btn btn-ink w-full">Post</button>
      </form>
    </HubModal>
    <HubModal :model-value="!!asking" :title="`Tell ${asking?.first_name} you’re interested`" @update:model-value="asking = null">
      <form class="space-y-3" @submit.prevent="interest">
        <textarea v-model="msg" rows="3" class="field resize-none" placeholder="What would you bring? (optional)" />
        <button class="btn btn-ink w-full">Send</button>
      </form>
    </HubModal>
  </div>
</template>
