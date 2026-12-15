<script setup lang="ts">
import data from '~/content/applyMentor'

useHead({ title: data.meta.title, meta: [{ name: 'description', content: data.meta.description }] })
const route = useRoute()
// /partners links here with ?path=student|operator; show which mentor path they picked
const path = computed(() => data.pathParam[route.query.path as keyof typeof data.pathParam])
const model = reactive<Record<string, any>>({})
watchEffect(() => { model.mentorPath = path.value })
</script>

<template>
  <FormApplyLayout :eyebrow="data.hero.eyebrow" :title="data.hero.title" :sub="data.hero.subtitle"
    :extra="path ? `Path: ${path}` : undefined" :note="{ heading: data.intro.heading, body: data.intro.body }">
    <FormStepForm :sections="data.sections" :steps="data.steps.map(s => s.label)" :submit-label="data.submitLabel"
      :errors="data.errors" :model="model" />
  </FormApplyLayout>
</template>
