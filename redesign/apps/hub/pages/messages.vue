<script setup lang="ts">
const toast = useToast(); const route = useRoute()
const { user } = useAuth()
const threads = useHubData('threads', () => api('messages', { query: { threads: 1 } }).then(r => r.data), { dms: [], pods: [] } as any)
const withId = ref<string | null>((route.query.with as string) || null)
watch(() => threads.data.value.dms, d => { if (!withId.value && d.length) withId.value = d[0].other_user_id }, { immediate: true })
// A member opened from the directory may not have a thread yet.
const dir = useHubData('directory', () => api('directory').then(r => r.data), [] as any[])
const other = computed(() => threads.data.value.dms.find((d: any) => d.other_user_id === withId.value) ?? dir.data.value.find((p: any) => p.id === withId.value))
const msgs = ref<any[]>([])
async function load() {
  if (!withId.value) return
  try { msgs.value = (await api('messages', { query: { withUserId: withId.value } })).data } catch (e: any) { toast(e.message) }
}
watch(withId, async () => { msgs.value = []; await load(); const t = threads.data.value.dms.find((d: any) => d.other_user_id === withId.value); if (t) t.unread = 0 }, { immediate: true })
const body = ref(''); const feed = ref<HTMLElement>()
watch(msgs, () => nextTick(() => feed.value?.scrollTo({ top: 1e9 })))
async function send() {
  if (!body.value.trim() || !withId.value) return
  try { await api('messages', { method: 'POST', body: { toUserId: withId.value, body: body.value.trim() } }); body.value = ''; await load(); threads.refresh() } catch (e: any) { toast(e.message) }
}
let timer: ReturnType<typeof setInterval>
onMounted(() => { timer = setInterval(() => { load(); threads.refresh() }, 15000) }); onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div>
    <HubHead eyebrow="Messages" title="Your conversations" lede="Direct messages with members you’re connected to." />
    <HubState skeleton="list" :status="threads.status.value" :error="threads.error.value" :empty="!threads.data.value.dms.length && !withId" empty-text="No conversations yet. Connect with someone in the Directory, then message them." :rows="2" @retry="threads.refresh()">
      <div class="grid gap-4 lg:grid-cols-[300px_1fr]">
        <nav class="card h-fit p-2" aria-label="Conversations">
          <button v-for="d in threads.data.value.dms" :key="d.other_user_id" class="flex w-full items-center gap-3 rounded-2xl p-3 text-left transition" :class="d.other_user_id === withId ? 'bg-mint/60' : 'hover:bg-paper'" @click="withId = d.other_user_id">
            <HubAvatar :initials="initialsOf(fullName(d))" :hue="hueOf(d.other_user_id)" size="sm" />
            <span class="min-w-0 flex-1"><span class="block text-sm font-medium">{{ fullName(d) }}</span><span class="block truncate text-xs text-ink/50">{{ d.last_sender_id === user?.id ? 'You: ' : '' }}{{ d.last_body }}</span></span>
            <span v-if="d.unread" class="grid min-w-5 place-items-center rounded-full bg-coral px-1.5 text-[10px] font-semibold">{{ d.unread }}</span>
          </button>
        </nav>
        <section class="card flex h-[70vh] flex-col overflow-hidden">
          <header class="flex items-center gap-3 border-b border-ink/[.07] px-5 py-4">
            <template v-if="other"><HubAvatar :initials="initialsOf(fullName(other))" :hue="hueOf(withId!)" size="sm" /><h2 class="font-semibold">{{ fullName(other) }}</h2></template>
          </header>
          <div ref="feed" class="flex-1 space-y-2 overflow-y-auto p-5">
            <p v-if="!msgs.length" class="text-sm text-ink/45">Say hello.</p>
            <div v-for="m in msgs" :key="m.id" class="flex" :class="m.sender_id === user?.id ? 'justify-end' : ''">
              <p class="max-w-[75%] whitespace-pre-line rounded-2xl px-4 py-2 text-[15px]" :class="m.sender_id === user?.id ? 'bg-ink text-white' : 'bg-paper'">{{ m.body }}<span class="ml-2 text-[10px] opacity-50">{{ fmtTime(m.created_at) }}</span></p>
            </div>
          </div>
          <form class="flex gap-2 border-t border-ink/[.07] p-3" @submit.prevent="send">
            <input v-model="body" class="field" placeholder="Write a message" maxlength="2000">
            <button class="btn btn-ink shrink-0" :disabled="!body.trim()">Send</button>
          </form>
        </section>
      </div>
    </HubState>
  </div>
</template>
