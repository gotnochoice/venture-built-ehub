<script setup lang="ts">
import { modules } from '~/data/resources'
const route = useRoute()
const m = modules.find(x => x.slug === route.params.slug)
if (!m) throw createError({ statusCode: 404, statusMessage: 'Module not found' })
const { s, toggle } = useHub(); const toast = useToast()
// Placeholder items until the library API is connected: the count matches the live module.
const items = Array.from({ length: m.count }, (_, i) => ({ id: `${m.slug}-${i}`, title: `${m.title}, part ${i + 1}`, kind: i % 4 === 3 ? 'Material' : 'Video', length: `${6 + (i * 7) % 14} min` }))
const playing = ref<typeof items[number] | null>(null)
const root = ref<HTMLElement>(); useReveal(root)
</script>

<template>
  <div ref="root">
    <NuxtLink to="/resources" class="mb-4 inline-flex items-center gap-1 text-sm text-ink/55 hover:text-ink"><HubIcon name="arrow" :size="14" class="rotate-180" /> Library</NuxtLink>
    <HubHead eyebrow="Module" :title="m!.title" :lede="`${m!.count} items · ${items.filter(i => s.watched.includes(i.id)).length} done`" />
    <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <button v-for="it in items" :key="it.id" data-r class="card group overflow-hidden text-left" @click="playing = it">
        <div class="relative grid aspect-video place-items-center bg-deep">
          <div class="bg-grid-dark absolute inset-0 opacity-40" />
          <span class="relative grid size-12 place-items-center rounded-full bg-white/90 transition duration-300 group-hover:scale-110 group-hover:bg-brand"><HubIcon :name="it.kind === 'Video' ? 'play' : 'doc'" /></span>
          <span v-if="s.watched.includes(it.id)" class="absolute right-3 top-3 chip bg-brand">Done ✓</span>
        </div>
        <div class="p-4"><p class="text-sm font-medium">{{ it.title }}</p><p class="mt-1 text-xs text-ink/50">{{ it.kind }} · {{ it.length }}</p></div>
      </button>
    </div>
    <HubModal :model-value="!!playing" :title="playing?.title" wide @update:model-value="playing = null">
      <div class="grid aspect-video place-items-center rounded-2xl bg-ink text-white/60"><span class="flex items-center gap-2"><HubIcon name="play" /> {{ playing?.kind }}</span></div>
      <div class="mt-5 flex justify-end"><button class="btn btn-ink" @click="toast(toggle('watched', playing!.id) ? 'Marked as done' : 'Unmarked'); playing = null">{{ playing && s.watched.includes(playing.id) ? 'Done ✓' : 'Mark as done' }}</button></div>
    </HubModal>
  </div>
</template>
