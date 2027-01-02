<script setup lang="ts">
import data from '~/content/applyCreatives'

useHead({ title: data.meta.title })
const model = reactive<Record<string, any>>({})

/** Posts to the Creatives pipeline: club/api/applications/submit.js, kind: 'creative'. */
async function send(m: Record<string, any>) {
  await postForm('/applications/submit', {
    kind: 'creative',
    fullName: m.fullName, email: m.email, phone: m.phone,
    creativeTypes: m.creativeTypes, creativeTypesOther: m.creativeTypesOther,
    portfolioUrl: m.portfolioUrl,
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
