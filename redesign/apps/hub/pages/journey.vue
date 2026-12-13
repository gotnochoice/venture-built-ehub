<script setup lang="ts">
const { s } = useHub(); const toast = useToast()
const root = ref<HTMLElement>(); useReveal(root, () => s.value.journal.length)
const text = ref(''); const link = ref(''); const milestone = ref(false)
const entries = computed(() => [...s.value.journal].reverse())
function add() {
  if (!text.value.trim()) return
  s.value.journal.push({ id: `j${Date.now()}`, text: text.value.trim(), link: link.value.trim() || undefined, milestone: milestone.value, at: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) })
  text.value = ''; link.value = ''; milestone.value = false; toast('Logged')
}
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="My journey" title="What you did, week by week" lede="Small entries add up. Mentors read this before your reviews, and it becomes your story at the Grand Pitch." />
    <div class="grid items-start gap-6 lg:grid-cols-[380px_1fr]">
      <form data-r class="card space-y-3 p-6 lg:sticky lg:top-8" @submit.prevent="add">
        <h2 class="font-semibold">Log what you did</h2>
        <textarea v-model="text" rows="4" class="field resize-none" placeholder="Interviewed 5 vendors at the SUB. 3 said stock-outs cost them every week." />
        <input v-model="link" class="field" type="url" placeholder="Link (optional)">
        <label class="flex items-center gap-2 text-sm"><input v-model="milestone" type="checkbox" class="size-4 accent-[var(--color-brand)]"> This is a milestone</label>
        <button class="btn btn-ink w-full" :disabled="!text.trim()" :class="!text.trim() && 'opacity-40'">Add to journey</button>
      </form>
      <ol class="relative space-y-4 pl-8 before:absolute before:inset-y-2 before:left-[11px] before:w-px before:bg-ink/15">
        <li v-for="e in entries" :key="e.id" data-r class="relative">
          <span class="absolute -left-8 top-4 grid size-6 place-items-center rounded-full ring-4 ring-paper" :class="e.milestone ? 'bg-brand' : 'bg-white shadow-[0_0_0_1px_rgb(10_31_20/.15)]'"><HubIcon :name="e.milestone ? 'star' : 'check'" :size="12" /></span>
          <div class="card p-5">
            <div class="flex items-center gap-2"><span class="label-mono text-ink/45">{{ e.at }}</span><span v-if="e.milestone" class="chip bg-mint">Milestone</span></div>
            <p class="mt-2 text-[15px]">{{ e.text }}</p>
            <a v-if="e.link" :href="e.link" target="_blank" rel="noopener" class="mt-2 inline-block text-sm text-deep underline underline-offset-4">{{ e.link }}</a>
          </div>
        </li>
      </ol>
    </div>
  </div>
</template>
