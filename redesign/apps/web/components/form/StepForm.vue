<script setup lang="ts">
import { gsap } from 'gsap'

/**
 * Multi-step form driven by the content schema. Steps slide between each other; each step is
 * checked (native validity + the live site's own rules) before moving on.
 * Submissions are not wired to a backend yet: submit shows a notice instead of pretending to send.
 */
const props = defineProps<{
  sections: readonly any[]
  steps?: readonly string[]
  submitLabel: string
  errors?: Record<string, string>
  model: Record<string, any>
  /** Sends the form for real (upload files first, then POST). When absent the form stays unwired. */
  send?: (model: Record<string, any>) => Promise<void>
}>()

const step = ref(0)
const last = computed(() => step.value === props.sections.length - 1)
const fieldErrors = reactive<Record<string, string>>({})
const sent = ref(false)
const sendError = ref('')
const busy = ref(false)
const body = ref<HTMLElement | null>(null)
const nuxt = useNuxtApp()
const hubUrl = useRuntimeConfig().public.hubUrl as string
const labels = computed(() => props.steps ?? props.sections.map(s => s.title))

const fileFields = (f: any) => (f.type === 'file-group' ? f.files : f.type === 'file' ? [f] : [])
function check(): boolean {
  for (const k of Object.keys(fieldErrors)) delete fieldErrors[k]
  const els = body.value!.querySelectorAll<HTMLInputElement>('input, textarea, select')
  for (const el of els) if (!el.checkValidity()) { el.reportValidity(); return false }
  let ok = true
  for (const f of props.sections[step.value].fields) {
    const v = props.model[f.id]
    if ((f.type === 'checkbox-group' || f.type === 'day-chips') && f.required && !(v?.length || (f.other && props.model[f.other.id]))) {
      fieldErrors[f.id] = f.type === 'day-chips' ? props.errors?.noMeetingDay ?? 'Pick at least one.' : props.errors?.noHelpSelected ?? 'Pick at least one.'
      ok = false
    }
    for (const file of fileFields(f)) {
      const picked = props.model[file.id] as File | undefined
      if (file.required && !picked) { fieldErrors[f.id] = props.errors?.noCv ?? 'Please upload a file.'; ok = false }
      else if (picked && picked.type !== 'application/pdf') { fieldErrors[f.id] = props.errors?.notPdf ?? 'PDF only.'; ok = false }
      else if (picked && picked.size > 4 * 1024 * 1024) { fieldErrors[f.id] = props.errors?.tooLarge ?? 'Max 4MB.'; ok = false }
    }
  }
  return ok
}

async function go(d: number) {
  if (d > 0 && !check()) return
  const el = body.value!
  await gsap.to(el, { x: -d * 40, opacity: 0, duration: 0.25, ease: 'power2.in' })
  step.value += d
  await nextTick()
  ;(nuxt.$lenis as any)?.scrollTo(el, { offset: -140, duration: 0.6 })
  gsap.fromTo(el, { x: d * 40, opacity: 0 }, { x: 0, opacity: 1, duration: 0.5, ease: 'expo.out' })
  gsap.from(el.querySelectorAll('.ff'), { y: 24, opacity: 0, duration: 0.6, stagger: 0.05, ease: 'power3.out' })
}
async function submit() {
  if (!check()) return
  if (!props.send) { sent.value = true; return }
  busy.value = true
  sendError.value = ''
  try {
    await props.send(props.model)
    sent.value = true
  } catch (e: any) {
    sendError.value = e?.message ?? 'The application backend refused to answer. Try again in a moment.'
  } finally { busy.value = false }
}
</script>

<template>
  <form novalidate class="grid gap-6 md:gap-[3vw]" :class="sections.length > 1 ? 'md:grid-cols-[26%_1fr]' : 'md:grid-cols-1'" @submit.prevent="last ? submit() : go(1)">
    <!-- step rail: only taking part in the grid when there's more than one step, so a single-section
         form (Club, Campus Ambassador) doesn't get stranded in this column's 26% width with the rest
         of the row empty -->
    <ol v-if="sections.length > 1" class="flex gap-1 md:sticky md:top-[18vh] md:flex-col md:self-start">
      <li v-for="(l, i) in labels" :key="l" class="flex flex-1 items-center gap-3 md:flex-none">
        <span class="grid size-9 shrink-0 place-items-center rounded-full text-xs font-medium transition-colors duration-500"
          :class="i < step ? 'bg-brand text-ink' : i === step ? 'bg-ink text-white' : 'border border-ink/20 text-ink/50'">{{ i < step ? '✓' : String(i + 1).padStart(2, '0') }}</span>
        <span class="hidden text-sm font-medium md:block" :class="i === step ? '' : 'text-ink/45'">{{ l }}</span>
        <span v-if="i < labels.length - 1" class="h-px flex-1 bg-ink/15 md:hidden" />
      </li>
    </ol>

    <div>
      <div ref="body" class="rounded-[clamp(16px,1.4vw,24px)] bg-white/60 p-5 ring-1 ring-ink/10 md:p-[2.4vw]">
        <p class="font-hand text-[1.5rem] text-deep">{{ sections[step].number ?? String(step + 1).padStart(2, '0') }}</p>
        <h2 class="mt-1 text-[clamp(1.7rem,2.2vw,2.8rem)] font-medium">{{ sections[step].title }}</h2>
        <p v-if="sections[step].helper" class="mt-2 text-ink/65">{{ sections[step].helper }}</p>
        <div class="mt-8 grid gap-7">
          <FormField v-for="f in sections[step].fields" :key="f.id" :field="f" :model="model" :error="fieldErrors[f.id]" />
        </div>
        <slot name="after" :step="step" />
      </div>

      <div class="mt-4 flex items-center justify-between gap-2">
        <button v-if="step > 0" type="button" class="h-11 rounded-full border border-ink/25 px-5 text-sm font-medium transition hover:border-ink" @click="go(-1)">← Back</button>
        <span v-else />
        <button type="submit" class="cta cta--ink transition-opacity" :class="busy && 'opacity-50'" :disabled="busy || sent">
          <span class="cta__icon" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M3 11 11 3M5 3h6v6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg></span>
          <span class="cta__label">{{ sent ? 'Sent' : last ? submitLabel : 'Continue' }}</span>
        </button>
      </div>
      <p v-if="sent" class="mt-4 rounded-[14px] bg-mint/60 p-4 text-sm font-medium" role="status" aria-live="polite">
        Application submitted. You'll get a confirmation from the team. Meanwhile, <NuxtLink to="/community" class="underline underline-offset-4">join our Community on WhatsApp</NuxtLink>,
        and if you're already a member, head into <a :href="hubUrl" class="underline underline-offset-4">the Hub</a>.
      </p>
      <p v-else-if="sendError" class="mt-4 rounded-[14px] bg-coral/25 p-4 text-sm font-medium" role="alert" aria-live="polite">{{ sendError }}</p>
    </div>
  </form>
</template>
