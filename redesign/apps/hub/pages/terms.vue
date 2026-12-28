<script setup lang="ts">
// The Community Guidelines as a public page (no sign-in), so it has a web address: Google's sign-in setup and the website link to it.
definePageMeta({ layout: 'bare' })
useHead({ title: 'Community Guidelines · Venture Built Hub' })
</script>
<template>
  <div>
    <LegalNotice kind="guidelines" inline />
    <p class="pb-10 text-center text-sm text-ink/55"><NuxtLink to="/" class="underline">Venture Built Hub</NuxtLink> · <NuxtLink to="/privacy" class="underline">Privacy Notice</NuxtLink></p>
  </div>
</template>
