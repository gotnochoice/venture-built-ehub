<script setup lang="ts">
import { members, me } from '~/data/people'
const { s } = useHub(); const toast = useToast()
const root = ref<HTMLElement>(); useReveal(root, () => s.value.posts.length)
const form = reactive({ title: '', what: '', stage: 'Just an idea', roles: [] as string[], time: 'Part time', bring: '' })
const roleOpts = ['Developer', 'Designer', 'Marketer', 'Finance', 'Sales', 'Research']
const showForm = ref(false)
const seeded = members.filter(m => m.building && m.needs).map(m => ({ id: m.id, title: m.building!, what: m.bio, stage: 'Building it', roles: [m.needs!], time: 'Part time', bring: m.dept, who: m }))
const posts = computed(() => [...s.value.posts.map(p => ({ ...p, who: { ...members[0], name: me.name, initials: me.initials, hue: 'bg-brand-300' } })).reverse(), ...seeded])
function submit() {
  if (!form.title || !form.what || !form.roles.length) return toast('Add a title, what it is and at least one role')
  s.value.posts.push({ id: `p${Date.now()}`, ...form, roles: [...form.roles], at: 'Just now' })
  Object.assign(form, { title: '', what: '', stage: 'Just an idea', roles: [], time: 'Part time', bring: '' }); showForm.value = false
  toast('Posted. Members who match will see it.')
}
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Co-founders" title="Build with someone" lede="Post what you are building and who you need, or answer someone else’s post.">
      <button class="btn btn-ink" @click="showForm = true"><HubIcon name="plus" :size="16" /> Post what you’re building</button>
    </HubHead>
    <div class="grid gap-3 md:grid-cols-2">
      <article v-for="p in posts" :key="p.id" data-r class="card flex flex-col p-6">
        <div class="flex items-center gap-3"><HubAvatar :initials="p.who.initials" :hue="p.who.hue" size="sm" /><span class="text-sm">{{ p.who.name }}</span><span class="chip ml-auto">{{ p.stage }}</span></div>
        <h2 class="mt-4 text-xl font-semibold tracking-tight">{{ p.title }}</h2>
        <p class="mt-1 flex-1 text-sm text-ink/60">{{ p.what }}</p>
        <div class="mt-4 flex flex-wrap items-center gap-1.5"><span class="label-mono mr-1 text-ink/45">Needs</span><span v-for="r in p.roles" :key="r" class="chip bg-lime">{{ r }}</span><span class="chip">{{ p.time }}</span></div>
        <NuxtLink :to="`/messages?to=${p.who.id}`" class="btn btn-sm btn-line mt-5 self-start">I can help</NuxtLink>
      </article>
    </div>
    <HubModal v-model="showForm" title="Post what you’re building" wide>
      <form class="space-y-4" @submit.prevent="submit">
        <input v-model="form.title" class="field" placeholder="Title, e.g. Pre-orders for campus food vendors">
        <textarea v-model="form.what" rows="3" class="field resize-none" placeholder="What is it and why does it matter?" />
        <fieldset><legend class="mb-2 text-sm font-medium">Stage</legend><div class="flex flex-wrap gap-2">
          <label v-for="o in ['Just an idea', 'Building it', 'Launched']" :key="o" class="cursor-pointer rounded-full px-4 py-2 text-sm transition" :class="form.stage === o ? 'bg-ink text-white' : 'bg-paper'"><input v-model="form.stage" type="radio" :value="o" class="sr-only">{{ o }}</label></div></fieldset>
        <fieldset><legend class="mb-2 text-sm font-medium">Roles wanted</legend><div class="flex flex-wrap gap-2">
          <label v-for="o in roleOpts" :key="o" class="cursor-pointer rounded-full px-4 py-2 text-sm transition" :class="form.roles.includes(o) ? 'bg-brand' : 'bg-paper'"><input v-model="form.roles" type="checkbox" :value="o" class="sr-only">{{ o }}</label></div></fieldset>
        <fieldset><legend class="mb-2 text-sm font-medium">Time</legend><div class="flex flex-wrap gap-2">
          <label v-for="o in ['Side project', 'Part time', 'Full time']" :key="o" class="cursor-pointer rounded-full px-4 py-2 text-sm transition" :class="form.time === o ? 'bg-ink text-white' : 'bg-paper'"><input v-model="form.time" type="radio" :value="o" class="sr-only">{{ o }}</label></div></fieldset>
        <input v-model="form.bring" class="field" placeholder="What you bring">
        <button class="btn btn-brand w-full">Post</button>
      </form>
    </HubModal>
  </div>
</template>
