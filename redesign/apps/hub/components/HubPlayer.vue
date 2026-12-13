<script setup lang="ts">
// Plays a list of resources inside the Hub: videos in an embedded player, readings in the Hub's reader.
// Previous / Next walk through the list, so a member never has to leave the app for the week's prep.
const props = defineProps<{ items: any[]; title?: string }>()
const index = defineModel<number | null>({ default: null })
const emit = defineEmits<{ toggle: [item: any] }>()
const item = computed(() => index.value == null ? null : props.items[index.value])
const n = computed(() => props.items.length)
const { verified } = useWatchLog()

const url = computed(() => item.value?.file_url ?? '')
const yt = computed(() => ytId(url.value))
const vimeo = computed(() => url.value.match(/vimeo\.com\/(?:video\/)?(\d+)/)?.[1])
const drive = computed(() => url.value.match(/drive\.google\.com\/file\/d\/([\w-]+)/)?.[1])
const pdf = computed(() => /\.pdf($|\?)/i.test(url.value))
const isVideo = computed(() => !!(yt.value || vimeo.value || drive.value))

// Readings: the Hub's reader pulls the readable text of the page, so it opens here instead of in a new tab.
const reader = ref<any>(null); const reading = ref(false)
watch(item, async it => {
  reader.value = null
  if (!it || isVideo.value || pdf.value) return
  reading.value = true
  try { reader.value = (await api('resources', { query: { read: it.id } })).data ?? { error: true } } catch { reader.value = { error: true } } finally { reading.value = false }
}, { immediate: true })

const go = (d: number) => { if (index.value == null) return; const i = index.value + d; if (i >= 0 && i < n.value) index.value = i }
function doneAndNext() { if (item.value && !item.value.my_done) emit('toggle', item.value); if (index.value! < n.value - 1) go(1); else index.value = null }
const close = () => { index.value = null }
function key(e: KeyboardEvent) {
  if (index.value == null || /input|textarea/i.test((e.target as HTMLElement)?.tagName)) return
  if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1)
}
onMounted(() => addEventListener('keydown', key)); onBeforeUnmount(() => removeEventListener('keydown', key))
watch(index, i => { if (import.meta.client) document.documentElement.style.overflow = i == null ? '' : 'hidden' })
const kind = (r: any) => ytId(r.file_url) || /vimeo|drive\.google/.test(r.file_url ?? '') || r.resource_type === 'recording' ? 'Video' : 'Reading'
</script>

<template>
  <Teleport to="body">
    <Transition enter-from-class="opacity-0" leave-to-class="opacity-0" enter-active-class="transition duration-200" leave-active-class="transition duration-150">
      <div v-if="item" class="fixed inset-0 z-[75] flex bg-ink/70 backdrop-blur-sm md:p-6" role="dialog" aria-modal="true" :aria-label="item.title">
        <div class="mx-auto flex w-full max-w-6xl overflow-hidden bg-white shadow-2xl md:rounded-[28px]">
          <!-- Playlist -->
          <aside class="hidden w-72 shrink-0 flex-col border-r border-ink/[.07] bg-paper lg:flex">
            <p class="lbl px-5 pb-2 pt-5">{{ title ?? 'This week’s prep' }}</p>
            <ol class="flex-1 overflow-y-auto px-2 pb-3">
              <li v-for="(r, i) in items" :key="r.id">
                <button class="flex w-full items-start gap-3 rounded-2xl p-3 text-left transition" :class="i === index ? 'bg-white shadow-sm' : 'hover:bg-white/60'" @click="index = i">
                  <span class="grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold" :class="r.my_done ? 'bg-brand' : i === index ? 'bg-ink text-white' : 'bg-white text-ink/50'"><HubIcon v-if="r.my_done" name="check" :size="13" /><template v-else>{{ i + 1 }}</template></span>
                  <span class="min-w-0"><span class="block text-sm font-medium leading-snug">{{ r.title }}</span><span class="text-xs text-ink/45">{{ kind(r) }}</span></span>
                </button>
              </li>
            </ol>
          </aside>

          <div class="flex min-w-0 flex-1 flex-col">
            <header class="flex items-start gap-3 border-b border-ink/[.07] p-4 md:px-6">
              <div class="min-w-0 flex-1"><p class="text-xs text-ink/45">{{ index! + 1 }} of {{ n }} · {{ kind(item) }}</p><h2 class="truncate text-lg font-semibold">{{ item.title }}</h2></div>
              <button class="grid size-9 place-items-center rounded-full hover:bg-paper" aria-label="Close" @click="close"><HubIcon name="close" :size="18" /></button>
            </header>

            <div class="min-h-0 flex-1 overflow-y-auto p-4 md:p-6">
              <HubVideo v-if="yt" :id="`res-${item.id}`" :key="item.id" :url="url" />
              <div v-else-if="vimeo || drive || pdf" class="overflow-hidden rounded-2xl bg-ink" :class="pdf ? 'h-[70vh]' : 'aspect-video'">
                <iframe :key="item.id" :src="vimeo ? `https://player.vimeo.com/video/${vimeo}?dnt=1` : drive ? `https://drive.google.com/file/d/${drive}/preview` : url" class="size-full" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen :title="item.title" />
              </div>
              <template v-else>
                <div v-if="reading" class="grid gap-3"><div v-for="i in 6" :key="i" class="h-4 animate-pulse rounded bg-paper" :style="{ width: `${90 - i * 7}%` }" /></div>
                <article v-else-if="reader?.blocks?.length" class="mx-auto max-w-2xl">
                  <h3 v-if="reader.title" class="mb-4 text-2xl font-semibold tracking-tight">{{ reader.title }}</h3>
                  <template v-for="(b, i) in reader.blocks" :key="i"><h4 v-if="b.h" class="mb-2 mt-6 text-lg font-semibold">{{ b.t }}</h4><p v-else class="mb-4 leading-relaxed text-ink/80">{{ b.t }}</p></template>
                  <p v-if="reader.source" class="mt-6 text-xs text-ink/40">Source: {{ reader.source }}</p>
                </article>
                <div v-else class="mx-auto max-w-md py-10 text-center">
                  <p class="font-medium">This page can't be shown inside the Hub.</p>
                  <p class="mt-1 text-sm text-ink/55">Some sites block it. You can open the original, then come back and press Next.</p>
                  <a :href="url" target="_blank" rel="noopener" class="btn btn-sm btn-line mt-4">Open the original ↗</a>
                </div>
              </template>
              <p v-if="item.description" class="mx-auto mt-4 max-w-2xl text-sm text-ink/60">{{ item.description }}</p>
            </div>

            <footer class="flex flex-wrap items-center gap-2 border-t border-ink/[.07] p-4 md:px-6">
              <button class="btn btn-sm btn-line" :disabled="index === 0" @click="go(-1)">← Previous</button>
              <button class="btn btn-sm" :class="item.my_done ? 'btn-line' : 'btn-brand'" @click="emit('toggle', item)">{{ item.my_done ? 'Done ✓' : isVideo && yt && !verified(`res-${item.id}`) ? 'Mark as watched' : 'Mark as done' }}</button>
              <span class="ml-auto hidden text-xs text-ink/40 sm:inline">← → to move</span>
              <button class="btn btn-sm btn-ink" @click="doneAndNext">{{ index! < n - 1 ? (item.my_done ? 'Next →' : 'Done, next →') : 'Finish' }}</button>
            </footer>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
