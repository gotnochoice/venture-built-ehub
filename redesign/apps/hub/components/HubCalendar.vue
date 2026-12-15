<script setup lang="ts">
// "Add to calendar": Google Calendar, or an .ics file for Apple and Outlook with reminders.
const props = defineProps<{ event: any; small?: boolean }>()
const open = ref(false)
const el = ref<HTMLElement>()
onClickOutside(el, () => (open.value = false))
function onClickOutside(r: Ref<HTMLElement | undefined>, fn: () => void) {
  const h = (e: Event) => { if (r.value && !r.value.contains(e.target as Node)) fn() }
  onMounted(() => document.addEventListener('pointerdown', h)); onBeforeUnmount(() => document.removeEventListener('pointerdown', h))
}
</script>
<template>
  <div ref="el" class="relative">
    <button type="button" class="btn btn-line" :class="small && 'btn-sm'" :aria-expanded="open" @click="open = !open"><HubIcon name="calendar" :size="14" /> Add to calendar</button>
    <div v-if="open" class="absolute right-0 z-20 mt-2 w-52 overflow-hidden rounded-2xl bg-white p-1 text-sm shadow-xl ring-1 ring-ink/10">
      <a :href="googleCalUrl(props.event)" target="_blank" rel="noopener" class="block rounded-xl px-3 py-2 hover:bg-paper" @click="open = false">Google Calendar</a>
      <button type="button" class="block w-full rounded-xl px-3 py-2 text-left hover:bg-paper" @click="downloadIcs(props.event); open = false">Apple / Outlook (.ics)</button>
    </div>
  </div>
</template>
