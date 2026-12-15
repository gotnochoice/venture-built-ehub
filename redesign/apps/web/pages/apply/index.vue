<script setup lang="ts">
import data from '~/content/apply'

useHead({ title: data.meta.title })
const model = reactive<Record<string, any>>({})
</script>

<template>
  <FormApplyLayout :eyebrow="data.hero.eyebrow" :title="data.hero.title" :sub="data.hero.subtitle"
    :extra="data.hero.deadlineNote" :note="data.beforeYouApply">
    <FormStepForm :sections="data.sections" :steps="data.steps.map(s => s.label)" :submit-label="data.submitLabel"
      :errors="data.errors" :model="model" />
  </FormApplyLayout>
</template>
