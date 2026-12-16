<script setup lang="ts">
// The frame for the short account pages (sign up, forgot password, confirm email...): a card on the Hub's paper background.
defineProps<{ eyebrow?: string; title: string; lede?: string; wide?: boolean }>()
const siteUrl = useRuntimeConfig().public.siteUrl as string
</script>
<template>
  <div class="relative grid min-h-dvh place-items-center bg-paper px-4 py-10">
    <div class="bg-grid pointer-events-none absolute inset-0 opacity-60" />
    <div class="relative w-full" :class="wide ? 'max-w-[560px]' : 'max-w-[440px]'">
      <a :href="siteUrl" class="mb-6 flex items-center justify-center gap-2.5 font-medium"><VbMark class="size-8" /> Venture Built <span class="font-hand text-[1.45rem] text-deep">Hub</span></a>
      <div class="rounded-[28px] bg-white p-7 shadow-[0_20px_60px_-30px_rgb(10_31_20/.35)] md:p-9">
        <p v-if="eyebrow" class="label-mono text-ink/45">{{ eyebrow }}</p>
        <h1 class="mt-2 text-[2rem] font-medium leading-none tracking-[-0.04em]">{{ title }}</h1>
        <p v-if="lede" class="mt-3 text-[15px] text-ink/60">{{ lede }}</p>
        <div class="mt-6"><slot /></div>
      </div>
      <p class="mt-6 text-center text-sm text-ink/55"><slot name="foot" /></p>
    </div>
  </div>
</template>
