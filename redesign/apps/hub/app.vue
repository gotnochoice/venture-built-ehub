<script setup lang="ts">
// The same loader as the website plays on every full load of the Hub; it holds until the first page has rendered.
const ready = ref(false)
const revealed = useState('vb-intro-done', () => false)   // page entrances wait for this
useNuxtApp().hook('page:finish', () => { ready.value = true })
onMounted(() => setTimeout(() => { ready.value = true }, 8000))   // never hold anyone at the loader
</script>

<template>
  <NuxtLayout><NuxtPage /></NuxtLayout>
  <VbLoader :ready="ready" @reveal="revealed = true" />
</template>
