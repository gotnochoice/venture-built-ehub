<template>
  <!-- No sidebar: used while the onboarding checklist locks the Hub. -->
  <div class="bg-grid min-h-dvh">
    <header class="flex items-center gap-3 bg-ink px-5 py-4 text-white"><span class="font-semibold">Venture Built <i class="font-serif text-brand">Hub</i></span>
      <button class="ml-auto text-sm text-white/60 hover:text-white" @click="useAuth().logout()">Log out</button></header>
    <main class="mx-auto max-w-4xl px-4 pb-16 pt-6"><slot /></main>
    <HubToast />
  </div>
</template>
