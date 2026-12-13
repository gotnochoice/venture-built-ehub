<script setup lang="ts">
const msg = useState<{ id: number; text: string } | null>('toast', () => null)
let t: ReturnType<typeof setTimeout>
watch(msg, v => { if (!v) return; clearTimeout(t); t = setTimeout(() => (msg.value = null), 2400) })
</script>
<template>
  <Transition enter-from-class="translate-y-6 opacity-0" leave-to-class="translate-y-6 opacity-0" enter-active-class="transition duration-500 ease-[cubic-bezier(.22,1,.36,1)]" leave-active-class="transition duration-300">
    <div v-if="msg" :key="msg.id" role="status" class="fixed bottom-6 left-1/2 z-[80] -translate-x-1/2 rounded-full bg-ink px-5 py-3 text-sm text-white shadow-2xl">
      <span class="mr-2 inline-grid size-5 place-items-center rounded-full bg-brand text-ink"><HubIcon name="check" :size="12" /></span>{{ msg.text }}
    </div>
  </Transition>
</template>
