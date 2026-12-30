<script setup lang="ts">
const toast = useToast()
const { user } = useAuth()
const rooms = useHubData('forum', () => api('forum').then(r => r.data), [] as any[])
const roomId = ref<string | null>(null)
watch(() => rooms.data.value, r => { if (!roomId.value && r.length) roomId.value = r[0].id }, { immediate: true })
const room = computed(() => rooms.data.value.find((r: any) => r.id === roomId.value))
const posts = ref<any[]>([]); const loading = ref(false)
async function load() {
  if (!roomId.value) return
  loading.value = true
  try { posts.value = (await api('forum', { query: { roomId: roomId.value } })).data } catch (e: any) { toast(e.message) } finally { loading.value = false }
}
watch(roomId, async () => { posts.value = []; await load(); const r = room.value; if (r) r.unread = 0 })
// This week's question lives in General only, so the other rooms stay on their own topic.
const isGeneral = computed(() => /general/i.test(room.value?.name ?? ''))
const weekly = useHubData('weekly', () => api('weekly').then(r => r.data), null as any)
const answer = ref('')
async function postWeekly() {
  if (!answer.value.trim()) return
  try { await api('weekly', { method: 'POST', body: { action: 'answer', body: answer.value.trim() } }); answer.value = ''; await weekly.refresh(); toast('Answer posted') } catch (e: any) { toast(e.message) }
}
const body = ref(''); const replyTo = ref<any>(null)
async function send() {
  if (!body.value.trim()) return
  try { await api('forum', { method: 'POST', body: { roomId: roomId.value, body: body.value.trim(), replyToId: replyTo.value?.id } }); body.value = ''; replyTo.value = null; await load(); nextTick(() => feed.value?.scrollTo({ top: 1e9, behavior: 'smooth' })) } catch (e: any) { toast(e.message) }
}
const feed = ref<HTMLElement>()
watch(posts, () => nextTick(() => feed.value?.scrollTo({ top: 1e9 })))

// Message actions: edit your own (24h), delete your own, WhatsApp-style time and day dividers.
const editing = ref<{ id: string; text: string } | null>(null)
const clockOf = (t: string) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
function dayLabel(t: string) {
  const d = new Date(t), now = new Date()
  if (d.toDateString() === now.toDateString()) return 'Today'
  if (d.toDateString() === new Date(+now - 864e5).toDateString()) return 'Yesterday'
  return d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' })
}
const sameDay = (a: string, b: string) => new Date(a).toDateString() === new Date(b).toDateString()
const timeline = computed(() => {
  const out: any[] = []
  for (const p of posts.value) {
    if (!out.length || !sameDay(p.created_at, out[out.length - 1].p?.created_at ?? '')) out.push({ day: dayLabel(p.created_at) })
    out.push({ p })
  }
  return out
})
async function saveEdit() {
  const e2 = editing.value
  if (!e2) return
  const before = posts.value.find(x => x.id === e2.id)
  if (!e2.text.trim() || e2.text.trim() === before?.body) { editing.value = null; return }
  try {
    await api('forum', { method: 'POST', body: { action: 'edit-message', id: e2.id, body: e2.text.trim() } })
    if (before) { before.body = e2.text.trim(); before.edited = true }
    editing.value = null; toast('Updated')
  } catch (e: any) { toast(e.message) }
}
async function removeMsg(p: any) {
  try {
    // Path ids don't reach the function on this deployment (Vercel edge misses /api/v1/<a>/<b>),
    // so the id rides as a query param on the one-segment shape that works.
    await api('forum', { method: 'DELETE', query: { id: p.id } })
    posts.value = posts.value.filter(x => x.id !== p.id)
    toast('Removed')
  } catch (e: any) { toast(e.message) }
}
let timer: ReturnType<typeof setInterval>
onMounted(() => { timer = setInterval(load, 20000) }); onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div>
    <HubHead eyebrow="Community" title="Talk to the whole Club" lede="Introduce yourself, ask for help, find people. Be kind, be specific." />
    <HubState skeleton="list" :status="rooms.status.value" :error="rooms.error.value" :empty="!rooms.data.value.length" empty-text="No rooms yet." :rows="2" @retry="rooms.refresh()">
      <div class="grid gap-4 lg:grid-cols-[280px_1fr]">
        <nav class="card h-fit p-2" aria-label="Rooms">
          <button v-for="r in rooms.data.value" :key="r.id" class="flex w-full items-start gap-3 rounded-2xl p-3 text-left transition" :class="r.id === roomId ? 'bg-mint/60' : 'hover:bg-paper'" @click="roomId = r.id">
            <span class="grid size-9 shrink-0 place-items-center rounded-xl bg-paper font-semibold">#</span>
            <span class="min-w-0 flex-1"><span class="block text-sm font-medium">{{ r.name }}</span><span class="block truncate text-xs text-ink/50">{{ r.last_body ? `${r.last_first}: ${r.last_body}` : r.description }}</span></span>
            <span v-if="r.unread" class="grid min-w-5 place-items-center rounded-full bg-coral px-1.5 text-[10px] font-semibold">{{ r.unread }}</span>
          </button>
        </nav>
        <section class="card flex h-[70vh] flex-col overflow-hidden">
          <header class="border-b border-ink/[.07] px-5 py-4"><h2 class="font-semibold"># {{ room?.name }}</h2><p class="text-xs text-ink/50">{{ room?.description }}</p></header>
          <div ref="feed" class="flex-1 space-y-4 overflow-y-auto p-5">
            <section v-if="isGeneral && weekly.data.value" class="rounded-2xl bg-sand/60 p-4">
              <p class="text-[11px] font-medium uppercase tracking-[.14em] text-ink/50">This week’s question</p>
              <p class="mt-1 font-hand text-[1.9rem] leading-none text-deep">{{ weekly.data.value.prompt }}</p>
              <p v-if="weekly.data.value.mine" class="mt-2 text-sm"><span class="font-medium">You:</span> {{ weekly.data.value.mine }}</p>
              <form v-else class="mt-3 flex gap-2" @submit.prevent="postWeekly"><input v-model="answer" class="field bg-white" placeholder="One line is enough" maxlength="200"><button class="btn btn-ink shrink-0" :disabled="!answer.trim()">Answer</button></form>
            </section>
            <p v-if="loading && !posts.length" class="text-sm text-ink/45">Loading…</p>
            <p v-else-if="!posts.length" class="text-sm text-ink/45">No posts yet. Start it off.</p>
            <template v-for="item in timeline" :key="item.day || item.p.id">
              <p v-if="item.day" class="!my-4 text-center"><span class="label-mono rounded-full bg-paper px-3 py-1">{{ item.day }}</span></p>
              <article v-else class="group flex gap-3">
              <HubAvatar :initials="initialsOf(fullName(item.p))" :hue="hueOf(item.p.sender_id)" size="sm" />
              <div class="min-w-0 flex-1">
                <p class="text-sm"><span class="font-medium">{{ fullName(item.p) }}</span><span v-if="trackTag(item.p.author_role)" class="ml-1.5 inline-block rounded-full px-2 py-px align-middle text-[10px] font-semibold uppercase tracking-wide" :class="trackTag(item.p.author_role)!.cls">{{ trackTag(item.p.author_role)!.label }}</span><span class="ml-2 text-[11px] text-ink/40">{{ clockOf(item.p.created_at) }}<template v-if="item.p.edited"> · edited</template></span></p>
                <p v-if="item.p.reply_body" class="mt-1 border-l-2 border-brand pl-2 text-xs text-ink/50">{{ item.p.reply_first }}: {{ item.p.reply_body }}</p>
                <template v-if="item.p.id === editing?.id">
                  <form class="mt-0.5 flex gap-2" @submit.prevent="saveEdit">
                    <input v-model="editing.text" class="field" maxlength="2000" aria-label="Edit message">
                    <button class="btn btn-sm btn-ink shrink-0">Save</button>
                    <button type="button" class="btn btn-sm btn-line shrink-0" @click="editing = null">Cancel</button>
                  </form>
                </template>
                <p v-else class="mt-0.5 whitespace-pre-line text-[15px]" :class="item.p.removed && 'italic text-ink/40'">{{ item.p.removed ? 'Removed' : item.p.body }}</p>
                <p v-if="!item.p.removed && item.p.sender_id === user?.id && editing?.id !== item.p.id" class="flex gap-3 opacity-0 transition group-hover:opacity-100">
                  <button class="text-xs text-ink/40 hover:text-ink" @click="replyTo = item.p">Reply</button>
                  <button class="text-xs text-ink/40 hover:text-ink" @click="editing = { id: item.p.id, text: item.p.body }">Edit</button>
                  <button class="text-xs text-ink/40 hover:text-ink" @click="removeMsg(item.p)">Remove</button>
                </p>
                <button v-else-if="!item.p.removed && item.p.sender_id !== user?.id" class="text-xs text-ink/40 opacity-0 transition hover:text-ink group-hover:opacity-100" @click="replyTo = item.p">Reply</button>
              </div>
              </article>
            </template>
          </div>
          <form class="border-t border-ink/[.07] p-3" @submit.prevent="send">
            <p v-if="replyTo" class="mb-2 flex items-center gap-2 text-xs text-ink/55">Replying to {{ replyTo.first_name }} <button type="button" class="underline" @click="replyTo = null">cancel</button></p>
            <div class="flex gap-2">
              <input v-model="body" class="field" :placeholder="`Post in #${room?.name ?? ''}`" maxlength="2000">
              <button class="btn btn-ink shrink-0" :disabled="!body.trim()">Post</button>
            </div>
          </form>
        </section>
      </div>
    </HubState>
  </div>
</template>
