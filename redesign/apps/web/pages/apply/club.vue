<script setup lang="ts">
import data from '~/content/applyClub'

useHead({ title: data.meta.title })
const model = reactive<Record<string, any>>({})

/** Posts to the live Club pipeline: club/api/applications/submit.js, kind: 'club' (shorter form, its own table). */
async function send(m: Record<string, any>) {
  await postForm('/applications/submit', {
    kind: 'club',
    fullName: m.fullName, email: m.email, phone: m.phone, department: m.department, level: m.level,
    groupFit: m.groupFit, focus: m.focus, why: m.why, followedSocials: !!m.followedSocials,
  })
}
</script>

<template>
  <FormApplyLayout :eyebrow="data.hero.eyebrow" :title="data.hero.title" :sub="data.hero.subtitle"
    :note="data.beforeYouApply">
    <FormStepForm :sections="data.sections" :submit-label="data.submitLabel" :errors="data.errors"
      :model="model" :send="send" />
    <div class="mt-10 rounded-[16px] bg-mint/50 p-6">
      <p class="label-mono text-deep">Already building something?</p>
      <p class="mt-2 max-w-[60ch] text-ink/70">The Club is year-round and open to everyone, but if you're already testing an idea and want a faster, hands-on 12-week push, you can also apply to our flagship Cohort programme.</p>
      <NuxtLink to="/apply" class="cta mt-4">Apply to the Cohort &rarr;</NuxtLink>
    </div>
  </FormApplyLayout>
</template>
