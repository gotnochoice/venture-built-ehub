<script setup lang="ts">
// A simple admin table: columns + rows, with a search box, a count and an empty message. Cells can be overridden with
// a slot named after the column key: <template #cell-name="{ row }">…</template>
const props = withDefaults(defineProps<{ rows: any[]; columns: { key: string; label: string; class?: string }[]; search?: (row: any) => string; empty?: string; rowKey?: string }>(), { empty: 'Nothing here yet.', rowKey: 'id' })
const q = ref('')
const shown = computed(() => !q.value || !props.search ? props.rows : props.rows.filter(r => props.search!(r).toLowerCase().includes(q.value.toLowerCase())))
defineExpose({ shown })
</script>
<template>
  <div class="card overflow-hidden p-0">
    <div v-if="search || $slots.tools" class="flex flex-wrap items-center gap-3 border-b border-ink/[.06] p-3">
      <input v-if="search" v-model="q" class="field max-w-xs py-2" placeholder="Search" aria-label="Search">
      <span class="text-xs text-ink/45">{{ shown.length }} of {{ rows.length }}</span>
      <div class="ml-auto flex flex-wrap gap-2"><slot name="tools" :shown="shown" /></div>
    </div>
    <div class="overflow-x-auto">
      <table class="w-full text-left text-sm">
        <thead><tr class="border-b border-ink/[.06]"><th v-for="c in columns" :key="c.key" class="lbl whitespace-nowrap px-4 py-3 font-normal" :class="c.class">{{ c.label }}</th></tr></thead>
        <tbody>
          <tr v-for="r in shown" :key="r[rowKey]" class="border-b border-ink/[.04] transition last:border-0 hover:bg-paper/60">
            <td v-for="c in columns" :key="c.key" class="px-4 py-3 align-top" :class="c.class"><slot :name="`cell-${c.key}`" :row="r">{{ r[c.key] ?? '—' }}</slot></td>
          </tr>
        </tbody>
      </table>
      <p v-if="!shown.length" class="p-8 text-center text-sm text-ink/50">{{ q ? `Nothing matches “${q}”.` : empty }}</p>
    </div>
  </div>
</template>
