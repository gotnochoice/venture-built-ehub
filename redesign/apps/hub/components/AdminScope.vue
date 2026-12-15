<script setup lang="ts">
// Chapter and cohort pickers for admin pages. `cohort` hides the cohort picker on pages that work on a whole chapter.
withDefaults(defineProps<{ cohort?: boolean; kinds?: string[] }>(), { cohort: true })
const { isSuper, chapters, chapterId, cohorts, cohortId } = useAdminScope()
const KIND: Record<string, string> = { program: 'Cohort', club_track: 'Club', community: 'Community' }
</script>
<template>
  <div class="mb-4 flex flex-wrap items-end gap-3">
    <label v-if="isSuper" class="fld min-w-48">Chapter<select v-model="chapterId"><option v-for="c in chapters.data.value" :key="c.id" :value="c.id">{{ c.name }}</option></select></label>
    <label v-if="cohort" class="fld min-w-56">Cohort<select v-model="cohortId"><option v-if="!cohorts.length" value="">No cohorts yet</option>
      <option v-for="c in cohorts.filter(c => !kinds || kinds.includes(c.kind))" :key="c.id" :value="c.id">{{ c.name }} · {{ KIND[c.kind] ?? c.kind }}</option></select></label>
    <div class="ml-auto flex flex-wrap items-center gap-2"><slot /></div>
  </div>
</template>
