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

/** Posts to the live team pipeline: club/api/team-applications/submit.js. The API only accepts
 * the three open roles, and its fourth question is required for each of them. */
async function send(m: Record<string, any>) {
  const payload: Record<string, any> = {
    fullName: m.fullName, email: m.email, phone: m.phone, department: m.department, level: m.level,
    referredBy: m.referredBy, linkedin: m.linkedin, role: m.role,
    ledBefore: m.q1, whyRole: m.q2, firstMonthPlan: m.q3, additionalInfo: m.q4,
  }
  payload.cvUrl = await uploadPdf(m.cvFile as File)
  await postForm('/team-applications/submit', payload)
}
</script>

<template>
  <FormApplyLayout :eyebrow="data.eyebrow" :title="data.title" :sub="data.subtitle" :note="data.beforeYouApply">
    <FormStepForm :sections="sections" :steps="data.steps" :submit-label="data.submitLabel" :errors="data.errors" :model="model" :send="send" />
  </FormApplyLayout>
</template>
