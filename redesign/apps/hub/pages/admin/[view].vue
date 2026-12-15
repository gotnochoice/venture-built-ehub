<script setup lang="ts">
import { ADMIN } from '~/data/nav'
// Fallback for an admin section that is not in the new admin yet: say so and link to the classic admin.
const route = useRoute()
const item = computed(() => ADMIN.flatMap(g => g.items).find(i => i.to === route.path))
</script>
<template>
  <div>
    <HubHead eyebrow="Admin" :title="item?.label ?? 'Admin'" lede="This part of the admin is still being moved into the new design." />
    <section class="card p-8 text-center">
      <p class="text-ink/60">Until then, use the classic admin for this.</p>
      <a href="/admin-classic/" class="btn btn-ink mt-4 inline-flex">Open the classic admin</a>
    </section>
  </div>
</template>
