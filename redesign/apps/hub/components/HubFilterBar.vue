<script setup lang="ts">
// Search box + chip filters with counts, used by Investors, Problems, Opportunities and Tools.
defineProps<{ chips: { value: string; label: string; n?: number }[]; placeholder: string; count: number; noun: string }>()
const q = defineModel<string>('q', { default: '' })
const active = defineModel<string>('active', { default: 'all' })
</script>
<template>
  <div class="sticky top-14 z-20 -mx-4 mb-6 bg-paper/85 px-4 py-3 backdrop-blur-md lg:top-0 md:-mx-8 md:px-8">
    <div class="flex flex-wrap items-center gap-2">
      <label class="flex h-10 w-full items-center gap-2 rounded-full bg-white px-4 text-sm shadow-[0_0_0_1px_rgb(10_31_20/.08)] focus-within:shadow-[0_0_0_1px_rgb(10_31_20/.5)] sm:w-72"><HubIcon name="search" :size="16" class="text-ink/40" /><input v-model="q" class="min-w-0 flex-1 bg-transparent outline-none" :placeholder="placeholder"></label>
      <button v-for="c in chips" :key="c.value" class="h-10 rounded-full px-4 text-sm font-medium transition" :class="active === c.value ? 'bg-ink text-white' : 'bg-white text-ink/65 shadow-[0_0_0_1px_rgb(10_31_20/.08)] hover:text-ink'" @click="active = c.value">
        {{ c.label }}<span v-if="c.n != null" class="ml-1 opacity-50">{{ c.n }}</span>
      </button>
      <slot />
      <span class="label-mono ml-auto text-ink/45">{{ count }} {{ noun }}</span>
    </div>
  </div>
</template>
