<script setup lang="ts">
const props = defineProps<{ error: { statusCode?: number; statusMessage?: string } }>()
</script>
<template>
  <NuxtLayout>
    <div class="grid min-h-[60vh] place-items-center text-center">
      <div>
        <p class="font-hand text-3xl text-brand">Lost?</p>
        <h1 class="text-[clamp(4rem,10vw,8rem)] font-semibold leading-none tracking-tighter">{{ props.error.statusCode ?? 404 }}</h1>
        <p class="mt-2 text-ink/60">{{ props.error.statusCode === 404 ? 'That page isn’t in the Hub.' : props.error.statusMessage }}</p>
        <button class="btn btn-ink mt-6" @click="clearError({ redirect: '/' })">Back to dashboard</button>
      </div>
    </div>
  </NuxtLayout>
</template>
