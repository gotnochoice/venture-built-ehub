<script setup lang="ts">
import type { Level } from '~/utils/learning'
// "What level are you?" then a short check at that level. Pass and your choice is confirmed; miss and you start one level down.
const open = defineModel<boolean>({ default: false })
const props = defineProps<{ club?: boolean }>()   // Club class: advice for the 9 modules instead of a library start point
const { show } = useCelebrate()
const { savePlacement, lib } = useLearning()
const step = ref<'pick' | 'quiz' | 'done'>('pick')
const chosen = ref<Level>('beginner'); const i = ref(0); const picks = ref<number[]>([])
const qs = computed(() => PLACEMENT[chosen.value])
const score = computed(() => picks.value.filter((p, k) => p === qs.value[k].correct).length)
const placed = computed(() => placeFrom(chosen.value, score.value))
const startMod = computed(() => lib.data.value[startIndex(placed.value, lib.data.value.length)])
watch(open, o => { if (o) { step.value = 'pick'; i.value = 0; picks.value = [] } })
function choose(l: Level) { chosen.value = l; step.value = 'quiz'; i.value = 0; picks.value = [] }
function answer(k: number) {
  picks.value[i.value] = k
  if (i.value < qs.value.length - 1) setTimeout(() => i.value++, 250)
  else setTimeout(() => { step.value = 'done'; savePlacement({ chosen: chosen.value, placed: placed.value, score: score.value, at: new Date().toISOString() })
    // The level follows the member on any device: mirrored to their profile (learn_v2.sql), silently on failure.
    api('learn', { method: 'POST', body: { action: 'place', level: placed.value } }).catch(() => {})
    if (props.club) { open.value = false; show({ icon: LEVEL_ICON[placed.value], title: placed.value === chosen.value ? `You're ${placed.value === 'expert' ? 'an' : 'a'} ${LEVEL_LABEL[placed.value]}!` : `You're starting as ${placed.value === 'expert' ? 'an' : 'a'} ${LEVEL_LABEL[placed.value]}`, text: `${score.value} of ${qs.value.length} right. ${CLUB_ADVICE[placed.value]}`, to: '/class', cta: 'Go to the Club class' }) } }, 250)
}
const LEVEL_ICON: Record<Level, string> = { beginner: '🌱', intermediate: '🚀', expert: '🦅' }
const CLUB_ADVICE: Record<Level, string> = {
  beginner: 'Start at Module 1 and take it one lesson at a time.',
  intermediate: 'You know the basics: Modules 1 to 3 will go fast. Put your energy into users, market and first customers.',
  expert: 'Move quickly through Modules 1 to 5 and dig into first customers, business model, team and pitching.',
}
const blurb: Record<Level, string> = { beginner: 'New to startups. You want the basics done right.', intermediate: 'You\'ve talked to users and know words like CAC and churn.', expert: 'You\'ve built or raised before and want the hard parts.' }
</script>
<template>
  <HubModal v-model="open" :title="step === 'pick' ? 'What level are you?' : step === 'quiz' ? `${LEVEL_LABEL[chosen]} check` : 'You\'re placed'">
    <div v-if="step === 'pick'" class="space-y-2">
      <p class="mb-3 text-sm text-ink/60">Pick the level you think fits. Then answer {{ PLACEMENT.beginner.length }} quick questions at that level, so you {{ club ? 'know where to put your energy in the Club class' : 'start at the right place' }}.</p>
      <button v-for="l in LEVELS" :key="l" class="flex w-full items-center gap-4 rounded-2xl bg-paper p-4 text-left transition hover:bg-mint/60" @click="choose(l)">
        <span class="chip" :class="LEVEL_TONE[l]">{{ LEVEL_LABEL[l] }}</span><span class="flex-1 text-sm text-ink/65">{{ blurb[l] }}</span><HubIcon name="arrow" :size="16" />
      </button>
    </div>
    <div v-else-if="step === 'quiz'">
      <div class="flex gap-1"><span v-for="(_, k) in qs" :key="k" class="h-1 flex-1 rounded-full" :class="k < i ? 'bg-brand' : k === i ? 'bg-ink' : 'bg-paper'" /></div>
      <p class="mt-5 text-lg font-medium leading-snug">{{ qs[i].text }}</p>
      <div class="mt-4 space-y-2">
        <button v-for="(o, k) in qs[i].options" :key="o" class="w-full rounded-2xl p-4 text-left text-sm transition" :class="picks[i] === k ? 'bg-ink text-white' : 'bg-paper hover:bg-mint/60'" @click="answer(k)">{{ o }}</button>
      </div>
      <p class="mt-4 text-xs text-ink/45">Question {{ i + 1 }} of {{ qs.length }}</p>
    </div>
    <div v-else class="text-center">
      <span class="chip mx-auto text-base" :class="LEVEL_TONE[placed]">{{ LEVEL_LABEL[placed] }}</span>
      <p class="mt-4 text-lg font-medium">{{ placed === chosen ? `Confirmed: you're ${LEVEL_LABEL[placed]}.` : `We'll start you at ${LEVEL_LABEL[placed]}.` }}</p>
      <p class="mt-1 text-sm text-ink/60">{{ score }} of {{ qs.length }} right{{ placed === chosen ? ` · +${POINTS.level} points` : '. You need ' + PASS + ' to confirm ' + LEVEL_LABEL[chosen] + '. You can try again any time.' }}</p>
      <p v-if="startMod" class="mt-4 rounded-2xl bg-paper p-4 text-sm">Your starting point: <span class="font-medium">Module {{ startMod.moduleNumber }}, {{ startMod.title }}</span></p>
      <div class="mt-5 flex justify-center gap-2">
        <NuxtLink v-if="startMod" :to="`/learn/${startMod.id}`" class="btn btn-ink" @click="open = false">Start there</NuxtLink>
        <button class="btn btn-line" @click="open = false">Close</button>
      </div>
    </div>
  </HubModal>
</template>
