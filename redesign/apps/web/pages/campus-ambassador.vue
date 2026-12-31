<script setup lang="ts">
import data from '~/content/applyCampusAmbassador'

useHead({ title: data.meta.title })
const model = reactive<Record<string, any>>({})

/** Posts to the live Campus Ambassador pipeline: club/api/applications/submit.js, kind: 'campus-ambassador'. */
async function send(m: Record<string, any>) {
  await postForm('/applications/submit', {
    kind: 'campus-ambassador',
    fullName: m.fullName, email: m.email, phone: m.phone, university: m.university,
    department: m.department, level: m.level, whyYou: m.whyYou, growthPlan: m.growthPlan,
    howHeard: m.howHeard, linkedin: m.linkedin, referredBy: m.referredBy,
    followedSocials: !!m.followedSocials,
  })
}
</script>

<template>
  <FormApplyLayout :eyebrow="data.hero.eyebrow" :title="data.hero.title" :sub="data.hero.subtitle"
    :note="data.beforeYouApply">
    <FormStepForm :sections="data.sections" :submit-label="data.submitLabel" :errors="data.errors"
      :model="model" :send="send" />
  </FormApplyLayout>
</template>
