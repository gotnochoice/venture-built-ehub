<script setup lang="ts">
const toast = useToast()
const log = useHubData('builder-log', () => api('builder-log').then(r => r.data), [] as any[])
const root = ref<HTMLElement>(); useReveal(root, () => log.data.value.length)
const TYPES: Record<string, string> = { validated_problem: 'Validated the problem', talked_to_users: 'Talked to users', first_prototype: 'First prototype', first_user: 'First user', shipped: 'Shipped something', completed_resource: 'Finished a resource', other: 'Other' }
// What each kind of step means, so members know when an entry counts as a milestone.
const RULES: Record<string, { counts: string; proof: string }> = {
  validated_problem: { counts: 'At least 5 people in your target group told you the problem is real and costly to them.', proof: 'Interview notes or a summary of what they said.' },
  talked_to_users: { counts: 'You had real conversations with possible users this week (not friends being polite).', proof: 'Who you spoke to and what you learned.' },
  first_prototype: { counts: 'Something people can click, try or hold, even if it is rough: a no-code page, a Figma flow, a paper mock.', proof: 'A link or screenshot.' },
  first_user: { counts: 'Someone outside your team used it for its real purpose, ideally without you sitting next to them.', proof: 'Who it was and what happened.' },
  shipped: { counts: 'A version is live and anyone in your target group can get to it.', proof: 'The live link.' },
  completed_resource: { counts: 'You finished a module or resource from the library and used it on your idea.', proof: 'What you changed because of it.' },
  other: { counts: 'Anything else that moved you forward. Mentors judge it on what you show.', proof: 'Whatever shows the step.' },
}
const text = ref(''); const link = ref(''); const type = ref('talked_to_users'); const busy = ref(false)
async function add() {
  if (!text.value.trim()) return
  busy.value = true
  try { await api('builder-log', { method: 'POST', body: { body: text.value.trim(), milestoneType: type.value, evidenceUrl: link.value.trim() || null } }); text.value = ''; link.value = ''; await log.refresh(); toast('Logged') }
  catch (e: any) { toast(e.message) } finally { busy.value = false }
}
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="My journey" title="What you did, week by week" lede="Small entries add up. Mentors read this before reviews, and it becomes your story at the Grand Pitch." />
    <div class="grid items-start gap-6 lg:grid-cols-[380px_1fr]">
      <form data-r class="card space-y-3 p-6 lg:sticky lg:top-8" @submit.prevent="add">
        <h2 class="font-semibold">Log what you did</h2>
        <textarea v-model="text" rows="4" class="field resize-none" placeholder="Interviewed 5 vendors at the SUB. 3 said stock-outs cost them every week." />
        <select v-model="type" class="field" aria-label="Kind of step"><option v-for="(l, v) in TYPES" :key="v" :value="v">{{ l }}</option></select>
        <div class="rounded-2xl bg-mint/50 p-3 text-sm">
          <p><span class="font-medium">Counts when:</span> {{ RULES[type].counts }}</p>
          <p class="mt-1 text-ink/65"><span class="font-medium text-ink">Show:</span> {{ RULES[type].proof }}</p>
        </div>
        <input v-model="link" class="field" type="url" placeholder="Link to proof (recommended)">
        <button class="btn btn-ink w-full" :disabled="!text.trim() || busy" :class="(!text.trim() || busy) && 'opacity-40'">{{ busy ? 'Saving…' : 'Add to journey' }}</button>
      </form>
      <HubState skeleton="list" :status="log.status.value" :error="log.error.value" :empty="!log.data.value.length" empty-text="Nothing logged yet. Your first entry can be tiny." :rows="3" @retry="log.refresh()">
        <ol class="relative space-y-4 pl-8 before:absolute before:inset-y-2 before:left-[11px] before:w-px before:bg-ink/15">
          <li v-for="e in log.data.value" :key="e.id" data-r class="relative">
            <span class="absolute -left-8 top-4 grid size-6 place-items-center rounded-full bg-brand ring-4 ring-paper"><HubIcon name="star" :size="12" /></span>
            <div class="card p-5">
              <div class="flex flex-wrap items-center gap-2"><span class="label-mono text-ink/45">{{ fmtDate(e.created_at) }}</span><span class="chip bg-mint">{{ TYPES[e.milestone_type] ?? e.milestone_type }}</span></div>
              <p class="mt-2 text-[15px]">{{ e.body }}</p>
              <a v-if="e.evidence_url" :href="e.evidence_url" target="_blank" rel="noopener" class="mt-2 inline-block break-all text-sm text-deep underline underline-offset-4">{{ e.evidence_url }}</a>
            </div>
          </li>
        </ol>
      </HubState>
    </div>
  </div>
</template>
