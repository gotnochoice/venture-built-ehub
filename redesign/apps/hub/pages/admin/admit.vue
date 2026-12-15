<script setup lang="ts">
// Admin: put a student straight into a cohort. Catch up people accepted on the marketing site, or find someone by email and admit them.
const toast = useToast()
const { cohortId, cohort } = useAdminScope()

// Sync accepted applicants (marketing-site "Accepted" who have since signed up on the Hub).
const syncing = ref(false); const synced = ref<any[] | null>(null)
async function sync() {
  if (!cohortId.value) return toast('Select a cohort first.')
  syncing.value = true; synced.value = null
  try {
    const r = await api('memberships', { method: 'POST', body: { action: 'sync-accepted', cohortId: cohortId.value } })
    synced.value = r.admitted ?? r.data?.admitted ?? []
    toast(synced.value!.length ? `Admitted ${synced.value!.length}` : 'Nothing to sync')
  } catch (e: any) { toast(e.message) } finally { syncing.value = false }
}

// Admit by email: look the person up first, then admit.
const email = ref(''); const found = ref<any>(undefined); const finding = ref(false); const admitting = ref(false)
async function find() {
  const e = email.value.trim(); if (!e) return
  finding.value = true; found.value = undefined
  try { found.value = (await api('users', { query: { email: e } })).data ?? null } catch (err: any) { toast(err.message) } finally { finding.value = false }
}
watch(email, () => { found.value = undefined })
async function admit() {
  if (!cohortId.value) return toast('Select a cohort first.')
  if (!found.value) return
  admitting.value = true
  try {
    await api('memberships', { method: 'POST', body: { cohortId: cohortId.value, userId: found.value.id } })
    toast(`${found.value.first_name} admitted into ${cohort.value?.name ?? 'the cohort'}`)
    email.value = ''; found.value = undefined
  } catch (e: any) { toast(e.message) } finally { admitting.value = false }
}
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Add a student" lede="Look up a registered user by email, then admit them into a cohort directly. This skips the application step." />
    <AdminScope />

    <div class="grid gap-4 lg:grid-cols-2">
      <section class="card p-6">
        <h2 class="font-semibold">Admit by email</h2>
        <p class="mt-1 text-sm text-ink/55">They go into <b>{{ cohort?.name ?? 'the cohort picked above' }}</b>.</p>
        <form class="mt-4 flex flex-wrap items-end gap-2" @submit.prevent="find">
          <label class="fld min-w-56 flex-1">Student email<input v-model="email" type="email" required placeholder="student@example.com"></label>
          <button class="btn btn-line" :disabled="finding || !email.trim()">{{ finding ? 'Finding…' : 'Find' }}</button>
        </form>
        <p v-if="found === null" class="mt-4 rounded-2xl bg-paper p-4 text-sm text-ink/60">No registered user with that email yet. They need to sign up first.</p>
        <div v-else-if="found" class="mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-paper p-4">
          <HubAvatar :initials="initialsOf(fullName(found))" :hue="hueOf(found.id)" />
          <div class="min-w-0 flex-1">
            <NuxtLink :to="`/members/${found.id}`" class="font-semibold hover:underline">{{ fullName(found) }}</NuxtLink>
            <p class="text-sm text-ink/55">{{ found.email }} · {{ roleLabel(found.role) }}</p>
          </div>
          <button class="btn btn-sm btn-ink" :disabled="admitting || !cohortId" @click="admit">{{ admitting ? 'Admitting…' : 'Admit' }}</button>
        </div>
      </section>

      <section class="card p-6">
        <h2 class="font-semibold">Sync accepted applicants</h2>
        <p class="mt-1 text-sm text-ink/55">Anyone already marked “Accepted” on the marketing site's Cohort application who has since signed up on the Hub, but isn't in a cohort yet.
          New signups after being accepted are admitted automatically. This is a one-click catch-up for anyone who registered before that.</p>
        <button class="btn btn-ink mt-4" :disabled="syncing || !cohortId" @click="sync">{{ syncing ? 'Syncing…' : `Sync into ${cohort?.name ?? 'this cohort'}` }}</button>
        <div v-if="synced" class="mt-4 rounded-2xl p-4 text-sm" :class="synced.length ? 'bg-mint' : 'bg-paper'">
          <p v-if="!synced.length">Nothing to sync. Everyone accepted who has signed up is already in a cohort.</p>
          <template v-else><p class="font-medium">Admitted {{ synced.length }}:</p>
            <ul class="mt-2 grid gap-1"><li v-for="a in synced" :key="a.id"><NuxtLink :to="`/members/${a.id}`" class="hover:underline">{{ fullName(a) }}</NuxtLink> <span class="text-ink/50">{{ a.email }}</span></li></ul></template>
        </div>
      </section>
    </div>
  </div>
</template>
