<script setup lang="ts">
// Earlier versions of a hand-in, newest first, folded away under one line. Shown to the team when they mark it.
defineProps<{ versions?: any[] }>()
const STATUS: Record<string, string> = { submitted: 'waiting to be marked', in_review: 'being reviewed', approved: 'approved', needs_revision: 'sent back' }
</script>

<template>
  <details v-if="versions?.length" class="mt-3 rounded-2xl ring-1 ring-ink/10">
    <summary class="cursor-pointer px-4 py-2.5 text-sm font-medium">Earlier versions ({{ versions.length }})</summary>
    <ol class="space-y-3 px-4 pb-4">
      <li v-for="(v, i) in versions" :key="i" class="min-w-0">
        <p class="label-mono text-ink/45">Version {{ versions.length - i }}<template v-if="v.handed_in_at"> · {{ fmtWhen(v.handed_in_at) }}</template><template v-if="v.status && STATUS[v.status]"> · {{ STATUS[v.status] }}</template></p>
        <p v-if="v.content" class="mt-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere] rounded-xl bg-paper p-3 text-sm text-ink/75">{{ v.content }}</p>
        <a v-if="v.file_url" :href="v.file_url" target="_blank" rel="noopener" class="btn btn-sm btn-line mt-2">View that file ↗</a>
      </li>
    </ol>
  </details>
</template>
