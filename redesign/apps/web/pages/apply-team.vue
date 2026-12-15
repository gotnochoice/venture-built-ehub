<script setup lang="ts">
import team from '~/content/joinTeam'

const data = team.applicationForm
useHead({ title: 'Apply to the Team | Venture Built' })
const model = reactive<Record<string, any>>({})

// The Leadership questions change with the role picked in step 2, as on the live form.
const sections = computed(() => data.sections.map((s) => {
  if (!('questionsByRole' in s)) return s
  const q = (s.questionsByRole as Record<string, any>)[model.role] ?? s.questionsByRole.default
  return {
    number: s.number, title: s.title,
    fields: [1, 2, 3, 4].map(n => ({
      id: `q${n}`, label: q[`q${n}`], type: 'textarea',
      required: n < 4 ? true : !!q.q4Required,
      helper: q[`q${n}Hint`], optionalTag: n === 4 && !q.q4Required ? q.q4OptionalTag : undefined,
    })),
  }
}))
</script>

<template>
  <FormApplyLayout :eyebrow="data.eyebrow" :title="data.title" :sub="data.subtitle" :note="data.beforeYouApply">
    <FormStepForm :sections="sections" :steps="data.steps" :submit-label="data.submitLabel" :errors="data.errors" :model="model" />
  </FormApplyLayout>
</template>
