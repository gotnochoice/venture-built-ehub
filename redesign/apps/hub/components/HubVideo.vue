<script setup lang="ts">
// A YouTube player that counts only time the video is really playing. Dragging to the end adds nothing,
// because only small, steady steps of the play head (at normal speeds) are counted.
const props = defineProps<{ id: string; url: string }>()
const emit = defineEmits<{ progress: [watched: number, duration: number] }>()
const { log, record } = useWatchLog()
const host = ref<HTMLElement>()
const watched = ref(log.value[props.id]?.watched ?? 0)
const duration = ref(log.value[props.id]?.duration ?? 0)
const pct = computed(() => duration.value ? Math.min(100, Math.round(watched.value / duration.value * 100)) : 0)
let player: any, timer: ReturnType<typeof setInterval> | undefined, last = -1

function loadApi(): Promise<any> {
  const w = window as any
  if (w.YT?.Player) return Promise.resolve(w.YT)
  return new Promise(resolve => {
    const prev = w.onYouTubeIframeAPIReady
    w.onYouTubeIframeAPIReady = () => { prev?.(); resolve(w.YT) }
    if (!document.getElementById('yt-api')) { const s = document.createElement('script'); s.id = 'yt-api'; s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s) }
  })
}
function tick() {
  if (!player?.getCurrentTime) return
  const t = player.getCurrentTime(), rate = player.getPlaybackRate?.() || 1
  if (last >= 0 && t > last && t - last <= 1.5 * Math.min(rate, 2)) watched.value = Math.min(duration.value || Infinity, watched.value + (t - last))
  last = t
  record(props.id, Math.round(watched.value), duration.value); emit('progress', watched.value, duration.value)
}
onMounted(async () => {
  const YT = await loadApi()
  player = new YT.Player(host.value, {
    videoId: ytId(props.url), host: 'https://www.youtube-nocookie.com', playerVars: { rel: 0, modestbranding: 1, playsinline: 1 },
    events: {
      onReady: () => { duration.value = Math.round(player.getDuration() || 0); emit('progress', watched.value, duration.value) },
      onStateChange: (e: any) => {
        if (e.data === YT.PlayerState.PLAYING) { last = player.getCurrentTime(); clearInterval(timer); timer = setInterval(tick, 1000) }
        else { tick(); clearInterval(timer); last = -1 }
      },
    },
  })
})
onBeforeUnmount(() => { clearInterval(timer); player?.destroy?.() })
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
</script>
<template>
  <div>
    <div class="aspect-video w-full overflow-hidden rounded-2xl bg-deep"><div ref="host" class="size-full" /></div>
    <div class="mt-3 flex items-center gap-3 text-xs text-ink/55">
      <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-paper"><div class="h-full rounded-full transition-[width] duration-700" :class="pct >= 90 ? 'bg-brand' : 'bg-ink/60'" :style="{ width: `${pct}%` }" /></div>
      <span class="shrink-0 tabular-nums">{{ pct >= 90 ? 'Watched ✓' : `Watched ${mmss(watched)}${duration ? ` of ${mmss(duration)}` : ''}` }}</span>
    </div>
  </div>
</template>
