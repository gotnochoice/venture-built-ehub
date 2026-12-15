<script setup lang="ts">
defineProps<{ initials: string; hue?: string; size?: 'sm' | 'md' | 'lg'; src?: string | null }>()
</script>
<template>
  <span class="grid shrink-0 place-items-center overflow-hidden rounded-full font-semibold text-ink"
    :class="[hue ?? 'bg-mint', size === 'lg' ? 'size-16 text-xl' : size === 'sm' ? 'size-7 text-[10px]' : 'size-10 text-[13px]']">
    <img v-if="src" :src="src" alt="" class="size-full object-cover" loading="lazy"><template v-else>{{ initials }}</template>
  </span>
</template>
