<script setup lang="ts">
import { members } from '~/data/people'
const ranked = [...members].sort((a, b) => b.points - a.points)
const top = ranked.slice(0, 3); const rest = ranked.slice(3)
const max = ranked[0].points
const root = ref<HTMLElement>()
onMounted(async () => {
  const { gsap } = await import('gsap')
  gsap.from('.podium', { scaleY: 0, transformOrigin: 'bottom', duration: 1, ease: 'expo.out', stagger: .12 })
  gsap.from('.bar', { scaleX: 0, transformOrigin: 'left', duration: 1.2, ease: 'expo.out', stagger: .04, delay: .3 })
  gsap.from('.row', { opacity: 0, y: 14, duration: .6, ease: 'expo.out', stagger: .04, delay: .2 })
})
const order = [1, 0, 2]
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Leaderboard" title="Who’s showing up" lede="Points for sessions attended, assignments approved, journey entries and helping other members." />
    <div class="mb-8 grid grid-cols-3 items-end gap-3 md:mx-auto md:max-w-2xl">
      <div v-for="i in order" :key="i" class="flex flex-col items-center text-center">
        <HubAvatar :initials="top[i].initials" :hue="top[i].hue" size="lg" />
        <p class="mt-2 text-sm font-semibold">{{ top[i].name.split(' ')[0] }}</p><p class="text-xs text-ink/50">{{ top[i].points }} pts</p>
        <div class="podium mt-3 grid w-full place-items-start justify-center rounded-t-2xl pt-3 text-3xl font-semibold" :class="[i === 0 ? 'h-40 bg-brand' : i === 1 ? 'h-28 bg-mint' : 'h-20 bg-sand']">{{ i + 1 }}</div>
      </div>
    </div>
    <ol class="card divide-y divide-ink/[.06]">
      <li v-for="(m, i) in rest" :key="m.id" class="row flex items-center gap-4 px-5 py-3">
        <span class="label-mono w-6 text-ink/45">{{ i + 4 }}</span><HubAvatar :initials="m.initials" :hue="m.hue" size="sm" />
        <span class="w-44 truncate text-sm font-medium">{{ m.name }}</span>
        <span class="hidden h-2 flex-1 overflow-hidden rounded-full bg-paper sm:block"><span class="bar block h-full rounded-full bg-brand/70" :style="{ width: m.points / max * 100 + '%' }" /></span>
        <span class="inline-flex items-center gap-1 text-xs text-ink/50"><HubIcon name="fire" :size="13" />{{ m.streak }}w</span>
        <span class="w-16 text-right text-sm font-semibold">{{ m.points }}</span>
      </li>
    </ol>
  </div>
</template>
