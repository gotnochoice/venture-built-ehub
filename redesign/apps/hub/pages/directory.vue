<script setup lang="ts">
import { members, me, type Member } from '~/data/people'
const { s, toggle } = useHub(); const toast = useToast()
const q = ref(''); const path = ref('all'); const onlyOpen = ref(false)
const chips = ['all', 'Builder', 'Co-builder', 'Explorer'].map(v => ({ value: v, label: v === 'all' ? 'Everyone' : v, n: v === 'all' ? members.length : members.filter(m => m.pathway === v).length }))
const list = computed(() => members.filter(m => (path.value === 'all' || m.pathway === path.value) && (!onlyOpen.value || m.openToCobuild) && (!q.value || `${m.name} ${m.dept} ${m.tags.join(' ')} ${m.building ?? ''}`.toLowerCase().includes(q.value.toLowerCase()))))
const sel = ref<Member | null>(null)
const root = ref<HTMLElement>(); useReveal(root)
function connect(m: Member) { toast(toggle('connected', m.id) ? `Request sent to ${m.name.split(' ')[0]}` : 'Request withdrawn') }
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Member directory" title="Find your people" lede="Builders, co-builders and explorers from across the club. Filter by what they need and what they bring." />
    <section data-r class="card mb-6 flex flex-wrap items-center gap-5 p-5">
      <HubAvatar :initials="me.initials" hue="bg-brand-300" size="lg" />
      <div class="min-w-0 flex-1"><p class="font-semibold">{{ me.name }} <span class="font-normal text-ink/50">· {{ me.pathway }}</span></p>
        <div class="mt-2 flex items-center gap-3"><div class="h-1.5 w-48 overflow-hidden rounded-full bg-paper"><div class="h-full rounded-full bg-brand" :style="{ width: me.profile + '%' }" /></div><span class="text-xs text-ink/50">Profile {{ me.profile }}% complete</span></div></div>
      <button class="btn btn-line btn-sm"><HubIcon name="plus" :size="14" /> Add a project</button>
    </section>
    <HubFilterBar v-model:q="q" v-model:active="path" :chips="chips" placeholder="Name, department or skill" :count="list.length" noun="members">
      <label class="flex h-10 cursor-pointer items-center gap-2 rounded-full bg-white px-4 text-sm shadow-[0_0_0_1px_rgb(10_31_20/.08)]"><input v-model="onlyOpen" type="checkbox" class="accent-[var(--color-brand)]"> Open to co-build</label>
    </HubFilterBar>
    <TransitionGroup tag="div" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" move-class="transition duration-500 ease-[cubic-bezier(.22,1,.36,1)]" enter-from-class="opacity-0 scale-95" enter-active-class="transition duration-500" leave-active-class="hidden">
      <article v-for="m in list" :key="m.id" data-r class="card group flex cursor-pointer flex-col p-5 transition hover:shadow-[0_0_0_1px_rgb(10_31_20/.2)]" @click="sel = m">
        <div class="flex items-center gap-3"><HubAvatar :initials="m.initials" :hue="m.hue" /><div class="min-w-0 flex-1"><h2 class="truncate font-semibold">{{ m.name }}</h2><p class="text-xs text-ink/50">{{ m.pathway }} · {{ m.dept }} · {{ m.level }}</p></div></div>
        <p v-if="m.building" class="mt-3 text-sm"><span class="text-ink/50">Building</span> {{ m.building }}<template v-if="m.needs"> · <span class="text-ink/50">needs</span> {{ m.needs.toLowerCase() }}</template></p>
        <div class="mt-3 flex flex-wrap gap-1.5"><span v-for="t in m.tags" :key="t" class="chip">{{ t }}</span><span v-if="m.openToCobuild" class="chip bg-mint">Open to co-build</span></div>
        <button class="btn btn-sm mt-4 self-start" :class="s.connected.includes(m.id) ? 'btn-brand' : 'btn-line'" @click.stop="connect(m)">{{ s.connected.includes(m.id) ? 'Request sent' : 'Connect' }}</button>
      </article>
    </TransitionGroup>
    <HubModal :model-value="!!sel" @update:model-value="sel = null">
      <template v-if="sel">
        <div class="flex items-center gap-4"><HubAvatar :initials="sel.initials" :hue="sel.hue" size="lg" /><div><h2 class="text-xl font-semibold">{{ sel.name }}</h2><p class="text-sm text-ink/55">{{ sel.pathway }} · {{ sel.dept }} {{ sel.level }}</p></div></div>
        <p class="mt-5 text-[15px] text-ink/70">{{ sel.bio }}</p>
        <div class="mt-5 grid grid-cols-3 gap-2 text-center"><div class="rounded-xl bg-paper p-3"><p class="text-xl font-semibold">{{ sel.points }}</p><p class="text-xs text-ink/50">points</p></div><div class="rounded-xl bg-paper p-3"><p class="text-xl font-semibold">{{ sel.streak }}</p><p class="text-xs text-ink/50">week streak</p></div><div class="rounded-xl bg-paper p-3"><p class="text-xl font-semibold">{{ sel.tags.length }}</p><p class="text-xs text-ink/50">interests</p></div></div>
        <div class="mt-6 flex flex-wrap gap-2">
          <button class="btn" :class="s.connected.includes(sel.id) ? 'btn-brand' : 'btn-ink'" @click="connect(sel)">{{ s.connected.includes(sel.id) ? 'Request sent' : 'Connect' }}</button>
          <NuxtLink :to="`/messages?to=${sel.id}`" class="btn btn-line">Message</NuxtLink>
          <button class="btn btn-sm ml-auto self-center text-ink/50 hover:text-coral" @click="toast('Report sent to the team'); sel = null"><HubIcon name="flag" :size="14" /> Report</button>
        </div>
      </template>
    </HubModal>
  </div>
</template>
