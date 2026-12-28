<script setup lang="ts">
// The Club certificate: a public page anyone can open from a shared link (LinkedIn, a CV, an email). No sign-in needed.
definePageMeta({ layout: 'bare' })
const route = useRoute()
const code = computed(() => String(route.params.code || ''))
const cert = ref<any>(null), err = ref('')
onMounted(async () => {
  try { cert.value = (await $fetch<any>('/api/v1/awards', { query: { certificate: code.value } })).data }
  catch (e: any) { err.value = e?.data?.error || 'Certificate not found.' }
})
const url = computed(() => import.meta.client ? location.origin + `/certificate/${code.value}` : '')
const issued = computed(() => cert.value?.issuedAt ? new Date(cert.value.issuedAt) : new Date())
const when = computed(() => issued.value.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }))
// LinkedIn's own "Add to profile" link for certifications, and its share link.
const addToLinkedIn = computed(() => 'https://www.linkedin.com/profile/add?' + new URLSearchParams({
  startTask: 'CERTIFICATION_NAME', name: 'Venture Built Club: Startup Foundations', organizationName: 'Venture Built',
  issueYear: String(issued.value.getFullYear()), issueMonth: String(issued.value.getMonth() + 1), certUrl: url.value, certId: code.value.toUpperCase(),
}).toString())
const share = computed(() => 'https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(url.value))
const toast = useToast()
async function copy() { try { await navigator.clipboard.writeText(url.value); toast('Link copied') } catch { toast(url.value) } }
useHead(() => ({ title: cert.value ? `${cert.value.name} · Venture Built Club certificate` : 'Venture Built Club certificate' }))
</script>

<template>
  <main class="mx-auto max-w-4xl px-4 py-8 md:py-14">
    <p v-if="err" class="card p-8 text-center">{{ err }} <NuxtLink to="/" class="underline">Go to the Venture Built Hub</NuxtLink></p>
    <p v-else-if="!cert" class="card p-8 text-center text-ink/55">Loading the certificate…</p>
    <template v-else>
      <article class="cert relative overflow-hidden rounded-[28px] bg-white p-8 text-center shadow-sm ring-1 ring-ink/10 md:p-14">
        <div class="pointer-events-none absolute inset-3 rounded-[22px] border-2 border-brand/50 md:inset-4" />
        <p class="label-mono text-ink/50">Venture Built Club</p>
        <p class="mt-6 font-hand text-3xl text-deep md:text-4xl">Certificate of completion</p>
        <p class="mt-6 text-sm text-ink/55">This certifies that</p>
        <h1 class="mt-2 text-4xl font-semibold tracking-tight [overflow-wrap:anywhere] md:text-6xl">{{ cert.name }}</h1>
        <p class="mx-auto mt-5 max-w-xl text-[15px] text-ink/70">completed all 9 modules of the Venture Built Club class, <b>Startup Foundations</b>: every lesson, class test and assignment, from what a startup is to pitching and fundraising.</p>
        <ul class="mx-auto mt-6 flex max-w-2xl flex-wrap justify-center gap-1.5 text-xs">
          <li v-for="(m, i) in cert.modules" :key="m" class="chip">{{ i + 1 }}. {{ m }}</li>
        </ul>
        <div class="mt-8 flex flex-wrap items-end justify-center gap-10 text-sm">
          <div><p class="font-semibold">{{ when }}</p><p class="text-xs text-ink/50">Date</p></div>
          <div v-if="cert.chapter"><p class="font-semibold">{{ cert.chapter }}</p><p class="text-xs text-ink/50">Chapter</p></div>
          <div><p class="font-mono font-semibold">{{ code.toUpperCase() }}</p><p class="text-xs text-ink/50">Certificate ID</p></div>
        </div>
      </article>
      <div class="no-print mt-6 flex flex-wrap justify-center gap-2">
        <a :href="addToLinkedIn" target="_blank" rel="noopener" class="btn btn-ink">Add to LinkedIn profile</a>
        <a :href="share" target="_blank" rel="noopener" class="btn btn-line">Share on LinkedIn</a>
        <button class="btn btn-line" @click="copy">Copy link</button>
        <button class="btn btn-line" onclick="print()">Print or save as PDF</button>
      </div>
      <p class="no-print mt-4 text-center text-xs text-ink/45">Anyone with this link can check this certificate is real.</p>
    </template>
  </main>
</template>

<style scoped>
@media print { .no-print { display: none } .cert { box-shadow: none } }
</style>
