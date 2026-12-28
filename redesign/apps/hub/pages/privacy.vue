<script setup lang="ts">
// The Privacy Notice as a public page (no sign-in), so it has a web address: Google's sign-in setup and the website link to it.
definePageMeta({ layout: 'bare' })
useHead({ title: 'Privacy Notice · Venture Built Hub' })
</script>
<template>
  <div>
    <LegalNotice kind="privacy" inline />
    <p class="pb-10 text-center text-sm text-ink/55"><NuxtLink to="/" class="underline">Venture Built Hub</NuxtLink> · <NuxtLink to="/terms" class="underline">Community Guidelines</NuxtLink></p>
  </div>
</template>
