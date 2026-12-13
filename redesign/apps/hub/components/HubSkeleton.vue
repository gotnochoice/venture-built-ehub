<script setup lang="ts">
// Placeholder shaped like the content that is loading, with a soft shimmer.
//   cards  - grid of tiles (directory, tools, opportunities…)   list - rows (announcements, events, jobs…)
//   detail - side card + main card (profiles)                    form - labelled fields (settings, checklist)
withDefaults(defineProps<{ variant?: 'cards' | 'list' | 'detail' | 'form'; rows?: number }>(), { variant: 'cards', rows: 6 })
</script>

<template>
  <div aria-busy="true" aria-label="Loading">
    <div v-if="variant === 'cards'" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <div v-for="i in rows" :key="i" class="rounded-[22px] bg-white p-5 shadow-[0_0_0_1px_rgb(10_31_20/.06)]" :style="{ animationDelay: `${i * 60}ms` }">
        <div class="flex items-center gap-3"><span class="skel size-11 rounded-full" /><span class="grid flex-1 gap-2"><span class="skel h-3.5 w-2/3" /><span class="skel h-3 w-1/3" /></span></div>
        <span class="skel mt-5 block h-3 w-full" /><span class="skel mt-2 block h-3 w-11/12" /><span class="skel mt-2 block h-3 w-3/5" />
        <div class="mt-5 flex gap-1.5"><span class="skel h-5 w-14 rounded-full" /><span class="skel h-5 w-20 rounded-full" /><span class="skel h-5 w-12 rounded-full" /></div>
      </div>
    </div>

    <div v-else-if="variant === 'list'" class="grid gap-2.5">
      <div v-for="i in rows" :key="i" class="flex items-center gap-4 rounded-[22px] bg-white p-5 shadow-[0_0_0_1px_rgb(10_31_20/.06)]">
        <span class="skel size-10 shrink-0 rounded-2xl" />
        <span class="grid flex-1 gap-2"><span class="skel h-3.5" :style="{ width: `${70 - (i % 3) * 12}%` }" /><span class="skel h-3 w-2/5" /></span>
        <span class="skel hidden h-6 w-20 rounded-full sm:block" />
      </div>
    </div>

    <div v-else-if="variant === 'detail'" class="grid gap-4 lg:grid-cols-[320px_1fr]">
      <div class="grid justify-items-center gap-3 rounded-[22px] bg-white p-6 shadow-[0_0_0_1px_rgb(10_31_20/.06)]">
        <span class="skel size-20 rounded-full" /><span class="skel h-4 w-1/2" /><span class="skel h-3 w-1/3" />
        <span class="skel mt-3 h-8 w-full rounded-full" /><span class="skel h-8 w-full rounded-full" />
      </div>
      <div class="rounded-[22px] bg-white p-6 shadow-[0_0_0_1px_rgb(10_31_20/.06)]">
        <span class="skel block h-4 w-1/4" /><span class="skel mt-4 block h-3 w-full" /><span class="skel mt-2 block h-3 w-5/6" />
        <div v-for="i in 3" :key="i" class="mt-6"><span class="skel block h-2.5 w-20" /><div class="mt-2 flex gap-1.5"><span v-for="j in 4" :key="j" class="skel h-5 rounded-full" :style="{ width: `${40 + j * 9}px` }" /></div></div>
      </div>
    </div>

    <div v-else class="grid gap-4 rounded-[22px] bg-white p-6 shadow-[0_0_0_1px_rgb(10_31_20/.06)]">
      <span class="skel h-5 w-1/3" /><span class="skel h-3 w-2/3" />
      <div v-for="i in rows" :key="i" class="flex items-center gap-4 py-1"><span class="grid flex-1 gap-2"><span class="skel h-3.5 w-2/5" /><span class="skel h-3 w-3/5" /></span><span class="skel h-6 w-11 rounded-full" /></div>
    </div>
  </div>
</template>
