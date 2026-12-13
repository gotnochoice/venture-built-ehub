<script setup lang="ts">
const route = useRoute(); const toast = useToast()
const lib = useHubData('learn', () => api('learn').then(r => r.data), [] as any[])
const idx = computed(() => lib.data.value.findIndex((x: any) => x.id === route.params.slug))
const m = computed(() => lib.data.value[idx.value])
const prev = computed(() => lib.data.value[idx.value - 1])
const next = computed(() => lib.data.value[idx.value + 1])
watch(() => lib.status.value, s => { if (s === 'ready' && !m.value) showError({ statusCode: 404, statusMessage: 'Module not found' }) }, { immediate: true })
const root = ref<HTMLElement>(); useReveal(root, () => lib.status.value)
const reflection = ref(''); const busy = ref(false)
async function toggle(r: any) {
  try { await api('resources', { method: 'POST', body: { action: 'progress', id: r.id, done: !r.my_done } }); r.my_done = !r.my_done } catch (e: any) { toast(e.message) }
}
async function complete() {
  busy.value = true
  try { await api('learn', { method: 'POST', body: { moduleId: m.value.id, reflection: reflection.value.trim() || undefined } }); m.value.completed = true; toast('Module done. Nice.') } catch (e: any) { toast(e.message) } finally { busy.value = false }
}
const embed = (url: string) => { const id = url?.match(/(?:youtu\.be\/|v=)([\w-]{11})/)?.[1]; return id ? `https://www.youtube-nocookie.com/embed/${id}` : null }
const playing = ref<any>(null)
function view(r: any) { if (embed(r.file_url)) playing.value = r; else window.open(r.file_url, '_blank', 'noopener') }
</script>

<template>
  <div ref="root">
    <NuxtLink to="/resources" class="mb-4 inline-flex items-center gap-1 text-sm text-ink/55 hover:text-ink"><HubIcon name="arrow" :size="14" class="rotate-180" /> Library</NuxtLink>
    <HubState :status="lib.status.value" :error="lib.error.value" :rows="3" @retry="lib.refresh()">
      <template v-if="m">
        <HubHead :key="m.id" :eyebrow="`Module ${m.moduleNumber}`" :title="m.title" :lede="m.description" />
        <p v-if="!m.resources.length" class="rounded-[22px] bg-white p-8 text-center text-ink/55">Items for this module are on the way.</p>
        <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <article v-for="r in m.resources" :key="r.id" data-r class="card group overflow-hidden">
            <button class="relative grid aspect-video w-full place-items-center bg-deep" @click="view(r)">
              <div class="bg-grid-dark absolute inset-0 opacity-40" />
              <span class="relative grid size-12 place-items-center rounded-full bg-white/90 transition duration-300 group-hover:scale-110 group-hover:bg-brand"><HubIcon :name="r.resource_type === 'video' ? 'play' : 'doc'" /></span>
            </button>
            <div class="flex items-start gap-3 p-4">
              <p class="flex-1 text-sm font-medium">{{ r.title }}</p>
              <button class="chip shrink-0" :class="r.my_done ? 'bg-brand' : 'bg-paper'" @click="toggle(r)">{{ r.my_done ? 'Done ✓' : 'Mark done' }}</button>
            </div>
          </article>
        </div>
        <section data-r class="card mt-6 p-6 md:max-w-2xl">
          <template v-if="m.completed"><p class="flex items-center gap-2 font-medium"><HubIcon name="check" /> You finished this module.</p></template>
          <form v-else class="space-y-3" @submit.prevent="complete">
            <h2 class="font-semibold">Finished the module?</h2>
            <textarea v-model="reflection" rows="3" class="field resize-none" placeholder="One thing you’ll do differently now (optional)" />
            <button class="btn btn-brand" :disabled="busy">Mark module done</button>
          </form>
        </section>
        <nav class="mt-6 grid gap-3 sm:grid-cols-2" aria-label="More modules">
          <NuxtLink v-if="prev" :to="`/resources/${prev.id}`" class="card group p-5 transition hover:-translate-y-0.5">
            <span class="inline-flex items-center gap-1 text-xs text-ink/45"><HubIcon name="arrow" :size="13" class="rotate-180 transition-transform group-hover:-translate-x-1" /> Previous</span>
            <span class="mt-1 block font-semibold">{{ prev.title }}</span>
          </NuxtLink>
          <span v-else />
          <NuxtLink v-if="next" :to="`/resources/${next.id}`" class="card group p-5 text-right transition hover:-translate-y-0.5">
            <span class="inline-flex items-center gap-1 text-xs text-ink/45">Next <HubIcon name="arrow" :size="13" class="transition-transform group-hover:translate-x-1" /></span>
            <span class="mt-1 block font-semibold">{{ next.title }}</span>
          </NuxtLink>
          <NuxtLink v-else to="/resources" class="card p-5 text-right"><span class="text-xs text-ink/45">That’s the last one</span><span class="mt-1 block font-semibold">Back to the library</span></NuxtLink>
        </nav>
      </template>
    </HubState>
    <HubModal :model-value="!!playing" :title="playing?.title" wide @update:model-value="playing = null">
      <iframe v-if="playing" :src="embed(playing.file_url)!" class="aspect-video w-full rounded-2xl" allow="accelerometer; encrypted-media; picture-in-picture" allowfullscreen title="Video" />
      <div class="mt-5 flex justify-end"><button class="btn btn-ink" @click="toggle(playing); playing = null">{{ playing?.my_done ? 'Unmark' : 'Mark as done' }}</button></div>
    </HubModal>
  </div>
</template>
