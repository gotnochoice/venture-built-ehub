<template>
  <div class="min-h-dvh">
    <SitePreloader />
    <RouteWipe />
    <SiteNav />
    <CursorGrid />
    <main>
      <slot />
    </main>
    <SiteFooter />
  </div>
</template>
