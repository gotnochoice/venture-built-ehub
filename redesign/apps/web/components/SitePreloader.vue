<script setup lang="ts">
// The website's intro: the shared Venture Built loader (packages/ui/components/VbLoader.vue),
// plus holding scroll at the top and starting the hero animations as the panel wipes away.
const intro = useIntroDone()
const lenis = import.meta.client ? useNuxtApp().$lenis : null
onMounted(() => { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; window.scrollTo(0, 0) })
</script>

<template>
  <VbLoader @start="lenis?.stop()" @reveal="intro = true" @done="intro = true; lenis?.start()" />
</template>
