<script setup lang="ts">
import { rooms, seedChat, members } from '~/data/people'
const { s } = useHub(); const toast = useToast()
const room = ref(rooms[0].id); const text = ref(''); const pane = ref<HTMLElement>()
const who = (id: string) => id === 'me' ? { name: 'You', initials: 'SM', hue: 'bg-brand-300' } : members.find(m => m.id === id)!
const msgs = computed(() => [...seedChat, ...s.value.chat].filter(m => m.room === room.value))
const unread = (id: string) => id === room.value ? 0 : seedChat.filter(m => m.room === id).length - 1
async function scroll() { await nextTick(); pane.value?.scrollTo({ top: pane.value.scrollHeight, behavior: 'smooth' }) }
watch(room, scroll); onMounted(scroll)
function send() {
  if (!text.value.trim()) return
  s.value.chat.push({ id: `c${Date.now()}`, room: room.value, from: 'me', text: text.value.trim(), time: new Date().toTimeString().slice(0, 5) })
  text.value = ''; scroll()
}
</script>

<template>
  <div>
    <HubHead eyebrow="Community" title="Talk to the club" />
    <div class="card grid h-[min(72vh,760px)] overflow-hidden md:grid-cols-[240px_1fr]">
      <aside class="flex gap-1 overflow-x-auto border-b border-ink/[.07] p-3 md:flex-col md:border-b-0 md:border-r">
        <button v-for="r in rooms" :key="r.id" class="flex shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm transition" :class="room === r.id ? 'bg-ink text-white' : 'hover:bg-paper'" @click="room = r.id">
          <span class="text-ink/40" :class="room === r.id && 'text-white/50'">#</span><span class="flex-1">{{ r.name }}</span>
          <span v-if="unread(r.id) > 0" class="grid min-w-5 place-items-center rounded-full bg-coral px-1 text-[10px] font-semibold text-ink">{{ unread(r.id) }}</span>
        </button>
      </aside>
      <section class="flex min-h-0 flex-col">
        <div class="border-b border-ink/[.07] px-5 py-3"><p class="font-semibold"># {{ rooms.find(r => r.id === room)!.name }}</p><p class="text-xs text-ink/50">{{ rooms.find(r => r.id === room)!.blurb }}</p></div>
        <div ref="pane" class="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          <div class="rounded-2xl bg-sand/50 p-4"><p class="label-mono text-ink/50">Today’s question</p><p class="mt-1 font-hand text-2xl leading-tight">What’s one thing a user said this week that surprised you?</p></div>
          <p class="text-center text-xs text-ink/40">Be kind. Report anything that breaks the community rules.</p>
          <TransitionGroup enter-from-class="opacity-0 translate-y-3" enter-active-class="transition duration-500 ease-[cubic-bezier(.22,1,.36,1)]">
            <div v-for="m in msgs" :key="m.id" class="group flex gap-3">
              <HubAvatar :initials="who(m.from).initials" :hue="who(m.from).hue" size="sm" />
              <div class="min-w-0 flex-1">
                <p class="text-sm"><span class="font-semibold">{{ who(m.from).name }}</span> <span class="text-xs text-ink/40">{{ m.time }}</span></p>
                <p class="text-[15px] text-ink/80">{{ m.text }}</p>
                <div class="mt-1 flex gap-3 text-xs text-ink/40 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100"><button class="hover:text-ink" @click="text = `@${who(m.from).name.split(' ')[0]} `">Reply</button><button v-if="m.from !== 'me'" class="hover:text-coral" @click="toast('Report sent to the team')">Report</button></div>
              </div>
            </div>
          </TransitionGroup>
        </div>
        <form class="flex gap-2 border-t border-ink/[.07] p-3" @submit.prevent="send">
          <input v-model="text" class="field" :placeholder="`Message #${rooms.find(r => r.id === room)!.name}`">
          <button class="btn btn-ink shrink-0" aria-label="Send"><HubIcon name="send" :size="16" /></button>
        </form>
      </section>
    </div>
  </div>
</template>
