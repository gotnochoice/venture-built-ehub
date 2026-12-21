<script setup lang="ts">
import data from '~/content/apply'

useHead({ title: data.meta.title })
const model = reactive<Record<string, any>>({})

/** Posts to the live Cohort pipeline: club/api/applications/submit.js (no kind = Cohort application). */
async function send(m: Record<string, any>) {
  const payload: Record<string, any> = {
    fullName: m.fullName, email: m.email, phone: m.phone, department: m.department, level: m.level,
    whoAreYou: m.whoAreYou, whatBuilding: m.whatBuilding, startupPull: m.startupPull,
    persistentProblem: m.persistentProblem, whatIsVentureBuilt: m.whatIsVentureBuilt,
    clubSkills: m.clubSkillsGrid ?? [], clubSkillsOther: m.clubSkillsOther,
    builderSkills: m.builderSkillsGrid ?? [], builderSkillsOther: m.builderSkillsOther,
    roleFit: m.roleFit, roleFitOther: m.roleFitOther, roleFitReason: m.roleFitReason,
    meetingDays: m.meetingDays ?? [], meetingTime: m.meetingTime,
    canCommitHours: m.commitHours, comfortablePitching: m.comfortPitch,
    followedSocials: !!m.followedSocials,
  }
  if (m.cvFile) payload.cvUrl = await uploadPdf(m.cvFile as File)
  if (m.deckFile) payload.pitchDeckUrl = await uploadPdf(m.deckFile as File)
  await postForm('/applications/submit', payload)
}
</script>

<template>
  <FormApplyLayout :eyebrow="data.hero.eyebrow" :title="data.hero.title" :sub="data.hero.subtitle"
    :extra="data.hero.deadlineNote" :note="data.beforeYouApply">
    <FormStepForm :sections="data.sections" :steps="data.steps.map(s => s.label)" :submit-label="data.submitLabel"
      :errors="data.errors" :model="model" :send="send" />
  </FormApplyLayout>
</template>
