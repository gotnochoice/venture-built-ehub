<script setup lang="ts">
const toast = useToast()
const { user } = useAuth()
const dir = useHubData('directory', () => api('directory').then(r => r.data), [] as any[])
// Connection state per member, from both boxes.
const links = useHubData('connections', async () => {
  const [rec, sent] = await Promise.all([api('connections', { query: { box: 'received' } }), api('connections', { query: { box: 'sent' } })])
  return [...rec.data.map((c: any) => ({ ...c, box: 'received' })), ...sent.data.map((c: any) => ({ ...c, box: 'sent' }))]
}, [] as any[])
const linkOf = (id: string) => links.data.value.find((c: any) => c.other_user_id === id)
const pending = computed(() => links.data.value.filter((c: any) => c.box === 'received' && c.status === 'pending'))
const q = ref(''); const role = ref('all')
const people = computed(() => dir.data.value.filter((p: any) => p.id !== user.value?.id))
// Best matches first: people whose skills and interests line up with what you're building or looking for.
const { score } = useMatch()
const fit = (p: any) => score(`${(p.skills || []).join(' ')} ${(p.interests || []).join(' ')} ${p.what_building ?? ''} ${p.looking_for ?? ''} ${p.bio ?? ''}`)
const helps = (p: any) => ['mentor', 'investor'].includes(p.role) || /\b(to mentor|can mentor|mentoring)\b/i.test(p.looking_for ?? '')
const searched = computed(() => people.value.filter((p: any) => !q.value || `${fullName(p)} ${p.department} ${p.what_building} ${(p.skills || []).join(' ')} ${(p.interests || []).join(' ')}`.toLowerCase().includes(q.value.toLowerCase())))
// Which group someone is in: Club, Cohort or Community (people not yet moved into the Club).
const GROUPS: Record<string, { key: string; label: string; cls: string }> = {
  club_member: { key: 'club', label: 'Club', cls: 'bg-brand/40' },
  cohort_member: { key: 'cohort', label: 'Cohort', cls: 'bg-sky' },
  community_member: { key: 'community', label: 'Community', cls: 'bg-paper' },
  member: { key: 'community', label: 'Community', cls: 'bg-paper' },
}
const groupOf = (p: any) => GROUPS[p.role] ?? null
const inGroup = (k: string) => (p: any) => groupOf(p)?.key === k
const chips = computed(() => [{ value: 'all', label: 'Best matches', n: searched.value.length }, { value: 'club', label: 'Club', n: searched.value.filter(inGroup('club')).length }, { value: 'cohort', label: 'Cohort', n: searched.value.filter(inGroup('cohort')).length }, { value: 'mentors', label: 'Mentors & alumni', n: searched.value.filter(helps).length }, { value: 'cobuild', label: 'Open to co-build', n: searched.value.filter((p: any) => p.open_to_co_build).length }].filter(c => c.value === 'all' || c.n))
const list = computed(() => searched.value.filter((p: any) => role.value === 'all' || (role.value === 'mentors' ? helps(p) : role.value === 'cobuild' ? p.open_to_co_build : inGroup(role.value)(p))).map((p: any) => ({ p, f: fit(p).score + (helps(p) ? 5 : 0) })).sort((a: any, b: any) => b.f - a.f).map((x: any) => x.p))
const root = ref<HTMLElement>(); useReveal(root, () => dir.status.value)
const target = ref<any>(null); const note = ref('')
const viewing = ref<any>(null)
async function connect() {
  try { await api('connections', { method: 'POST', body: { recipientId: target.value.id, message: note.value.trim() || undefined } }); toast(`Request sent to ${target.value.first_name}`); target.value = null; note.value = ''; links.refresh() } catch (e: any) { toast(e.message) }
}
async function respond(c: any, status: 'accepted' | 'declined') {
  try { await api('connections', { method: 'POST', body: { action: 'respond', connectionId: c.id, status } }); toast(status === 'accepted' ? 'Connected' : 'Declined'); links.refresh() } catch (e: any) { toast(e.message) }
}
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Directory" title="The people building with you" lede="Find someone with the skill you’re missing. Connect first, then message.">
      <NuxtLink to="/profile" class="btn btn-sm btn-brand">Edit your profile</NuxtLink>
    </HubHead>
    <section v-if="pending.length" data-r class="card mb-5 p-5">
      <p class="label-mono text-ink/45">Requests for you</p>
      <ul class="mt-2 divide-y divide-ink/[.07]">
        <li v-for="c in pending" :key="c.id" class="flex flex-wrap items-center gap-3 py-3">
          <HubAvatar :initials="initialsOf(fullName(c))" :hue="hueOf(c.other_user_id)" size="sm" />
          <span class="min-w-0 flex-1 text-sm"><span class="font-medium">{{ fullName(c) }}</span><span v-if="c.message" class="text-ink/55"> · “{{ c.message }}”</span></span>
          <button class="btn btn-sm btn-brand" @click="respond(c, 'accepted')">Accept</button>
          <button class="btn btn-sm btn-line" @click="respond(c, 'declined')">Decline</button>
        </li>
      </ul>
    </section>
    <HubFilterBar v-model:q="q" v-model:active="role" :chips="chips" placeholder="Search names, skills, what they’re building" :count="list.length" noun="members" />
    <HubState :status="dir.status.value" :error="dir.error.value" :empty="!list.length" empty-text="No members match." @retry="dir.refresh()">
      <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <article v-for="p in list" :key="p.id" data-r class="card relative flex flex-col p-5 transition hover:-translate-y-0.5">
          <button class="absolute inset-0 rounded-[inherit]" :aria-label="`View ${fullName(p)}`" @click="viewing = p" />
          <div class="flex items-center gap-3">
            <HubAvatar :initials="initialsOf(fullName(p))" :hue="hueOf(p.id)" :src="p.profile_image_url" />
            <div class="min-w-0"><h2 class="truncate font-semibold">{{ fullName(p) }}</h2><p class="truncate text-xs text-ink/50"><span v-if="groupOf(p)" class="mr-1.5 inline-block rounded-full px-2 py-px text-[10px] font-semibold uppercase tracking-wide text-ink/75" :class="groupOf(p)!.cls">{{ groupOf(p)!.label }}</span>{{ [p.department, p.year_level && `Year ${p.year_level}`].filter(Boolean).join(' · ') || (groupOf(p) ? '' : roleLabel(p.role)) }}</p></div>
            <span v-if="helps(p)" class="chip ml-auto shrink-0 bg-sand">{{ p.role === 'investor' ? 'Investor' : 'Mentor' }}</span>
            <span v-else-if="p.open_to_co_build" class="chip ml-auto shrink-0 bg-brand">Co-build</span>
          </div>
          <p v-if="fit(p).score >= 30" class="mt-3 w-fit rounded-full bg-brand/30 px-3 py-1 text-xs font-medium">Good match: {{ fit(p).reasons.join(', ') }}</p>
          <p v-if="p.what_building" class="mt-3 text-sm"><span class="label-mono mr-1 text-ink/45">Building</span>{{ p.what_building }}</p>
          <p v-if="p.bio" class="mt-2 line-clamp-2 text-sm text-ink/60">{{ p.bio }}</p>
          <div class="mt-3 flex flex-1 flex-wrap content-start gap-1.5"><span v-for="s in (p.skills || []).slice(0, 5)" :key="s" class="chip">{{ s }}</span></div>
          <div class="relative mt-4 flex gap-2">
            <NuxtLink v-if="linkOf(p.id)?.status === 'accepted'" :to="`/messages?with=${p.id}`" class="btn btn-sm btn-ink">Message</NuxtLink>
            <span v-else-if="linkOf(p.id)?.status === 'pending'" class="chip bg-sand">{{ linkOf(p.id).box === 'sent' ? 'Request sent' : 'Wants to connect' }}</span>
            <button v-else class="btn btn-sm btn-line" @click="target = p">Connect</button>
          </div>
        </article>
      </div>
    </HubState>
    <!-- Profile: what they're into, not how many things they listed -->
    <HubModal :model-value="!!viewing" :title="viewing ? fullName(viewing) : ''" @update:model-value="viewing = null">
      <template v-if="viewing">
        <div class="flex items-center gap-4">
          <HubAvatar :initials="initialsOf(fullName(viewing))" :hue="hueOf(viewing.id)" :src="viewing.profile_image_url" size="lg" />
          <div><p class="text-sm text-ink/55">{{ [viewing.department, viewing.year_level && `Year ${viewing.year_level}`].filter(Boolean).join(' · ') || roleLabel(viewing.role) }}</p>
            <span v-if="groupOf(viewing)" class="chip mt-1 mr-1" :class="groupOf(viewing)!.cls">{{ groupOf(viewing)!.label }} member</span><span v-if="viewing.open_to_co_build" class="chip mt-1 bg-brand">Open to co-build</span></div>
        </div>
        <p v-if="viewing.bio" class="mt-4 text-[15px] text-ink/70">{{ viewing.bio }}</p>
        <dl class="mt-4 space-y-3 text-sm">
          <div v-if="viewing.what_building"><dt class="text-[11px] font-medium uppercase tracking-[.14em] text-ink/40">Building</dt><dd class="mt-1">{{ viewing.what_building }}</dd></div>
          <div v-if="viewing.looking_for"><dt class="text-[11px] font-medium uppercase tracking-[.14em] text-ink/40">Looking for</dt><dd class="mt-1">{{ viewing.looking_for }}</dd></div>
          <div v-if="viewing.interests?.length"><dt class="text-[11px] font-medium uppercase tracking-[.14em] text-ink/40">Interested in</dt><dd class="mt-1.5 flex flex-wrap gap-1.5"><span v-for="i in viewing.interests" :key="i" class="chip bg-mint">{{ i }}</span></dd></div>
          <div v-if="viewing.skills?.length"><dt class="text-[11px] font-medium uppercase tracking-[.14em] text-ink/40">Skills</dt><dd class="mt-1.5 flex flex-wrap gap-1.5"><span v-for="i in viewing.skills" :key="i" class="chip">{{ i }}</span></dd></div>
        </dl>
        <div class="mt-6 flex gap-2">
          <NuxtLink v-if="linkOf(viewing.id)?.status === 'accepted'" :to="`/messages?with=${viewing.id}`" class="btn btn-ink">Message</NuxtLink>
          <span v-else-if="linkOf(viewing.id)?.status === 'pending'" class="chip bg-sand">{{ linkOf(viewing.id).box === 'sent' ? 'Request sent' : 'Wants to connect' }}</span>
          <button v-else class="btn btn-ink" @click="target = viewing; viewing = null">Connect</button>
          <NuxtLink :to="`/members/${viewing.id}`" class="btn btn-line ml-auto">Full profile</NuxtLink>
        </div>
      </template>
    </HubModal>
    <HubModal :model-value="!!target" :title="`Connect with ${target?.first_name}`" @update:model-value="target = null">
      <form class="space-y-3" @submit.prevent="connect">
        <textarea v-model="note" rows="3" class="field resize-none" placeholder="Say why you’d like to connect (optional)" />
        <button class="btn btn-ink w-full">Send request</button>
      </form>
    </HubModal>
  </div>
</template>
