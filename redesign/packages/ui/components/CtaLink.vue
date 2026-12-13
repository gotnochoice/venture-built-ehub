<script setup lang="ts">
const props = withDefaults(defineProps<{ to: string; variant?: 'deep' | 'brand' | 'light' | 'ghost' | 'ink' }>(), { variant: 'deep' })
const external = computed(() => /^https?:/.test(props.to))
</script>

<template>
  <NuxtLink :to="to" :external="external" :target="external ? '_blank' : undefined" :rel="external ? 'noopener' : undefined"
    class="cta" :class="`cta--${variant}`">
    <span class="cta__icon" aria-hidden="true">
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M3 11 11 3M5 3h6v6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </span>
    <span class="cta__label"><slot /></span>
  </NuxtLink>
</template>
