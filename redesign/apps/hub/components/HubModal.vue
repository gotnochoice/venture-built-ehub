<script setup lang="ts">
const open = defineModel<boolean>({ default: false })
defineProps<{ title?: string; wide?: boolean }>()
const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') open.value = false }
onMounted(() => addEventListener('keydown', onKey)); onBeforeUnmount(() => removeEventListener('keydown', onKey))
</script>
<template>
  <Teleport to="body">
    <Transition enter-from-class="opacity-0" leave-to-class="opacity-0" enter-active-class="transition duration-300" leave-active-class="transition duration-200">
      <div v-if="open" class="fixed inset-0 z-[70] grid place-items-center bg-ink/40 p-4 backdrop-blur-sm" @click.self="open = false">
        <div class="modal-panel max-h-[88vh] w-full overflow-y-auto rounded-[22px] bg-white p-6 shadow-2xl md:p-8" :class="wide ? 'max-w-3xl' : 'max-w-lg'" role="dialog" aria-modal="true" :aria-label="title">
          <div class="mb-4 flex items-start justify-between gap-4">
            <h2 v-if="title" class="text-xl font-semibold tracking-tight">{{ title }}</h2>
            <button class="ml-auto grid size-9 place-items-center rounded-full bg-paper transition hover:bg-mint" aria-label="Close" @click="open = false"><HubIcon name="close" :size="16" /></button>
          </div>
          <slot />
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
<style scoped>
.modal-panel { animation: pop .5s cubic-bezier(.22,1,.36,1); }
@keyframes pop { from { transform: translateY(18px) scale(.97); opacity: 0; } }
</style>
