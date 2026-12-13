<script setup lang="ts">
// Loading skeleton, error with retry, or an empty message, for any API-backed list.
defineProps<{ status: string; error?: string; empty?: boolean; emptyText?: string; rows?: number }>()
defineEmits<{ retry: [] }>()
</script>
<template>
  <div v-if="status === 'loading' || status === 'idle'" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true">
    <div v-for="i in rows ?? 6" :key="i" class="h-40 animate-pulse rounded-[22px] bg-white/70" :style="{ animationDelay: `${i * 80}ms` }" />
  </div>
  <div v-else-if="status === 'error'" class="flex flex-wrap items-center gap-4 rounded-[22px] bg-coral/25 p-6">
    <p class="flex-1 text-sm">{{ error || 'Something went wrong.' }}</p>
    <button class="btn btn-sm btn-ink" @click="$emit('retry')">Try again</button>
  </div>
  <p v-else-if="empty" class="rounded-[22px] bg-white p-10 text-center text-ink/55 shadow-[0_0_0_1px_rgb(10_31_20/.07)]">{{ emptyText ?? 'Nothing here yet.' }}</p>
  <slot v-else />
</template>
