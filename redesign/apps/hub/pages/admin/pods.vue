<script setup lang="ts">
// Admin: small peer groups (4-6) for self-paced Club members. Create pods, then add or remove members by email.
const toast = useToast()
const { chapterId } = useAdminScope()
const pods = ref<any[]>([]); const status = ref('idle'); const error = ref('')
const podId = ref(''); const members = ref<any[]>([]); const membersLoading = ref(false)
const newName = ref(''); const email = ref(''); const busy = ref('')

async function load() {
  if (!chapterId.value) { pods.value = []; status.value = 'ready'; return }
  if (!pods.value.length) status.value = 'loading'
  try {
    pods.value = (await api('pods', { query: { chapterId: chapterId.value } })).data ?? []
    status.value = 'ready'; error.value = ''
    if (!pods.value.some(p => p.id === podId.value)) podId.value = pods.value[0]?.id ?? ''
  } catch (e: any) { error.value = e.message; status.value = 'error' }
}
watch(chapterId, () => { pods.value = []; load() }, { immediate: true })

async function loadMembers() {
  if (!podId.value) { members.value = []; return }
  membersLoading.value = true
  try { members.value = (await api('pods', { query: { podId: podId.value } })).data?.members ?? [] }
  catch (e: any) { toast(e.message) } finally { membersLoading.value = false }
}
watch(podId, loadMembers, { immediate: true })
const pod = computed(() => pods.value.find(p => p.id === podId.value))

async function createPod() {
  const name = newName.value.trim(); if (!name || !chapterId.value) return
  busy.value = 'create'
  try { await api('pods', { method: 'POST', body: { chapterId: chapterId.value, name } }); newName.value = ''; toast('Pod created'); await load() }
  catch (e: any) { toast(e.message) } finally { busy.value = '' }
}

async function addMember() {
  const em = email.value.trim(); if (!em || !podId.value) return
  busy.value = 'add'
  try {
    const found = (await api('users', { query: { email: em } })).data
    if (!found) { toast('No registered user with that email yet.'); return }
    await api('pods', { method: 'POST', body: { action: 'add-member', podId: podId.value, userId: found.id } })
    toast(`${found.first_name} added to the pod`); email.value = ''
    await Promise.all([loadMembers(), load()])
  } catch (e: any) { toast(e.message) } finally { busy.value = '' }
}

async function removeMember(m: any) {
  if (!confirm(`Remove ${fullName(m)} from ${pod.value?.name ?? 'this pod'}?`)) return
  busy.value = m.id
  try {
    await api('pods', { method: 'POST', body: { action: 'remove-member', podId: podId.value, userId: m.id } })
    toast(`${fullName(m)} removed`); await Promise.all([loadMembers(), load()])
  } catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
// Note: renaming or deleting a pod is not possible: the pods API (backend/ehub/pods.js) only creates pods and adds or removes members.
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Pods" lede="Small peer groups (4-6) so self-paced Club members have specific people, not just a directory." />
    <AdminScope :cohort="false">
      <form class="flex flex-wrap items-end gap-2" @submit.prevent="createPod">
        <input v-model="newName" class="field py-2" placeholder="New pod name, e.g. Pod 1" aria-label="New pod name" required>
        <button class="btn btn-sm btn-ink" :disabled="busy === 'create' || !newName.trim()">Create pod</button>
      </form>
    </AdminScope>

    <HubState skeleton="list" :status="status" :error="error" :rows="3" :empty="!pods.length" empty-text="No pods in this chapter yet. Create one above." @retry="load">
      <div class="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <AdminTable :rows="pods" :columns="[{ key: 'name', label: 'Pod' }, { key: 'member_count', label: 'Members', class: 'text-right' }, { key: 'act', label: '', class: 'text-right' }]">
          <template #cell-name="{ row }"><span class="font-medium">{{ row.name }}</span></template>
          <template #cell-act="{ row }">
            <button class="btn btn-sm" :class="row.id === podId ? 'btn-ink' : 'btn-line'" @click="podId = row.id">{{ row.id === podId ? 'Managing' : 'Manage' }}</button>
          </template>
        </AdminTable>

        <section class="card p-5">
          <h2 class="font-semibold">{{ pod?.name ?? 'Pick a pod' }}</h2>
          <p class="text-sm text-ink/55">Add or remove members by email.</p>
          <form class="mt-4 flex flex-wrap gap-2" @submit.prevent="addMember">
            <input v-model="email" type="email" class="field flex-1 py-2" placeholder="student@example.com" aria-label="Student email">
            <button class="btn btn-sm btn-brand" :disabled="busy === 'add' || !podId || !email.trim()">Add to pod</button>
          </form>
          <div v-if="membersLoading" class="mt-4 grid gap-2"><div v-for="i in 3" :key="i" class="skel h-10" /></div>
          <p v-else-if="!members.length" class="mt-4 text-sm text-ink/55">No members in this pod yet.</p>
          <ul v-else class="mt-4 divide-y divide-ink/[.06]">
            <li v-for="m in members" :key="m.id" class="flex items-center gap-3 py-2.5">
              <HubAvatar :initials="initialsOf(fullName(m))" :hue="hueOf(m.id)" />
              <div class="min-w-0 flex-1"><p class="truncate font-medium">{{ fullName(m) }}</p><p class="truncate text-xs text-ink/55">{{ m.email }}</p></div>
              <button class="btn btn-sm btn-line" :disabled="busy === m.id" @click="removeMember(m)">Remove</button>
            </li>
          </ul>
        </section>
      </div>
    </HubState>
  </div>
</template>
