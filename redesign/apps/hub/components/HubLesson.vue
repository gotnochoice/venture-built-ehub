<script setup lang="ts">
// A video lesson from the Cohort curriculum: watch (only real play time counts), answer, sum up, hand in.
// The API also checks that enough time has passed since you opened it, and marks the answers.
const props = defineProps<{ lesson: any }>()
const emit = defineEmits<{ done: [] }>()
const toast = useToast()
const { verified } = useWatchLog()
const a = computed(() => props.lesson)
const started = ref(!!a.value.my_opened_at)
const watchedEnough = computed(() => !ytId(a.value.video_url) || verified(`lesson-${a.value.id}`))
const answers = reactive<Record<string, any>>({ ...(a.value.my_submission_answers?.answers ?? {}) })
const summary = ref(a.value.my_submission_answers?.summary ?? '')
const problems = ref<Record<string, string>>({}); const result = ref<any>(null); const busy = ref(false)
const words = computed(() => summary.value.split(/\s+/).filter((w: string) => /[a-z0-9]/i.test(w)).length)
const passed = computed(() => ['approved', 'reviewed'].includes(a.value.my_submission_status) || a.value.my_submission_status === 'submitted')

async function start() {
  try { await api('submissions', { method: 'POST', body: { assignmentId: a.value.id, action: 'open-lesson' } }); started.value = true } catch (e: any) { toast(e.message) }
}
async function send() {
  busy.value = true; problems.value = {}; result.value = null
  try {
    const r = await api('submissions', { method: 'POST', body: { assignmentId: a.value.id, answers, summary: summary.value } })
    if (r.result === 'fix') problems.value = Object.fromEntries(r.problems.map((p: any) => [p.id, p.message]))
    else { result.value = r; if (r.result !== 'try_again') { toast(r.result === 'complete' ? `Lesson complete · ${r.score}%` : 'Handed in for review'); emit('done') } }
  } catch (e: any) { toast(e.message) } finally { busy.value = false }
}
</script>

<template>
  <div class="mt-3 space-y-4">
    <div v-if="passed && !result" class="rounded-xl bg-mint/70 p-3 text-sm">
      <p class="flex items-center gap-2 font-medium"><HubIcon name="check" :size="15" /> {{ a.my_submission_status === 'submitted' ? 'Handed in, waiting for review' : 'Lesson complete' }}<span v-if="a.my_score != null" class="chip bg-white">{{ a.my_score }}%</span></p>
    </div>
    <button v-else-if="!started" class="btn btn-ink" @click="start"><HubIcon name="play" :size="14" /> Start lesson</button>
    <template v-else>
      <HubVideo v-if="ytId(a.video_url)" :id="`lesson-${a.id}`" :url="a.video_url" />
      <a v-else-if="a.video_url" :href="a.video_url" target="_blank" rel="noopener" class="btn btn-line">Open the video</a>
      <p v-if="!watchedEnough" class="rounded-xl bg-white p-3 text-sm text-ink/60">The questions open once you’ve watched 90% of the video. Skipping to the end doesn’t count.</p>
      <form v-else class="space-y-4" @submit.prevent="send">
        <div><p class="lbl">Class test</p><p class="text-sm text-ink/60">Multiple choice, then a short written answer and a summary. You need {{ a.pass_mark ?? 60 }}% on the multiple choice to pass.</p></div>
        <div v-for="(q, i) in a.questions" :key="q.id" class="rounded-xl bg-white p-4">
          <p class="text-sm font-medium">{{ i + 1 }}. {{ q.text }}</p>
          <div v-if="q.type === 'choice'" class="mt-2 space-y-1.5">
            <label v-for="(o, k) in q.options" :key="k" class="flex cursor-pointer items-center gap-2 rounded-lg p-2 text-sm transition" :class="answers[q.id] === k ? 'bg-mint/70' : 'hover:bg-paper'">
              <input v-model="answers[q.id]" type="radio" :name="`${a.id}-${q.id}`" :value="k" class="accent-[var(--color-deep)]">{{ o }}
            </label>
          </div>
          <textarea v-else v-model="answers[q.id]" rows="2" class="field mt-2 resize-none" :placeholder="`At least ${q.minWords || 8} words`" />
          <p v-if="problems[q.id]" class="mt-1 text-xs text-[#b4442c]">{{ problems[q.id] }}</p>
          <p v-if="result?.review?.find((x: any) => x.id === q.id && !x.ok)" class="mt-1 text-xs text-[#b4442c]">Not quite. {{ result.review.find((x: any) => x.id === q.id).why ?? 'Have another look at that part of the video.' }}</p>
        </div>
        <div class="rounded-xl bg-white p-4">
          <p class="text-sm font-medium">Sum up what the video taught you</p>
          <textarea v-model="summary" rows="4" class="field mt-2 resize-none" :placeholder="`In your own words, at least ${a.min_words || 60} words`" />
          <p class="mt-1 text-xs" :class="words >= (a.min_words || 60) ? 'text-deep' : 'text-ink/45'">{{ words }} / {{ a.min_words || 60 }} words</p>
          <p v-if="problems.summary" class="mt-1 text-xs text-[#b4442c]">{{ problems.summary }}</p>
        </div>
        <p v-if="result?.result === 'try_again'" class="rounded-xl bg-coral/30 p-3 text-sm">You scored {{ result.score }}%. You need {{ result.passMark ?? 60 }}% to pass. Fix the ones marked and try again.</p>
        <button class="btn btn-brand" :disabled="busy">{{ busy ? 'Checking…' : 'Hand in lesson' }}</button>
      </form>
    </template>
  </div>
</template>
