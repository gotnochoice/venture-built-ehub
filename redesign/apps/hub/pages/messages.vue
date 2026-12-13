<script setup lang="ts">
import { seedThreads, members } from '~/data/people'
const route = useRoute(); const { s } = useHub(); const toast = useToast()
const threads = computed(() => {
  const list = seedThreads.map(t => ({ ...t, msgs: [...t.msgs, ...(s.value.dm[t.with] ?? [])] }))
  const to = route.query.to as string | undefined
  if (to && !list.some(t => t.with === to) && members.some(m => m.id === to)) list.unshift({ id: `new-${to}`, with: to, msgs: s.value.dm[to] ?? [] })
  return list
})
const sel = ref((route.query.to as string) || seedThreads[0].with)
const cur = computed(() => threads.value.find(t => t.with === sel.value) ?? threads.value[0])
const person = computed(() => members.find(m => m.id === cur.value.with)!)
const text = ref(''); const pane = ref<HTMLElement>(); const mobileOpen = ref(!!route.query.to)
async function scroll() { await nextTick(); pane.value?.scrollTo({ top: pane.value.scrollHeight, behavior: 'smooth' }) }
watch(sel, scroll); onMounted(scroll)
function send() {
  if (!text.value.trim()) return
  ;(s.value.dm[sel.value] ??= []).push({ me: true, text: text.value.trim(), time: new Date().toTimeString().slice(0, 5) })
  text.value = ''; scroll()
}
</script>

<template>
  <div>
    <HubHead eyebrow="Messages" title="Direct messages" />
    <div class="card grid h-[min(72vh,760px)] overflow-hidden md:grid-cols-[280px_1fr]">
      <aside class="overflow-y-auto border-r border-ink/[.07] p-2" :class="mobileOpen && 'hidden md:block'">
        <button v-for="t in threads" :key="t.id" class="flex w-full items-center gap-3 rounded-xl p-3 text-left transition" :class="sel === t.with ? 'bg-mint/60' : 'hover:bg-paper'" @click="sel = t.with; mobileOpen = true">
          <HubAvatar :initials="members.find(m => m.id === t.with)!.initials" :hue="members.find(m => m.id === t.with)!.hue" />
          <span class="min-w-0 flex-1"><span class="block truncate text-sm font-medium">{{ members.find(m => m.id === t.with)!.name }}</span><span class="block truncate text-xs text-ink/50">{{ t.msgs.at(-1)?.text ?? 'Say hello' }}</span></span>
        </button>
      </aside>
      <section class="min-h-0 flex-col" :class="mobileOpen ? 'flex' : 'hidden md:flex'">
        <div class="flex items-center gap-3 border-b border-ink/[.07] px-4 py-3">
          <button class="grid size-8 place-items-center rounded-full bg-paper md:hidden" aria-label="Back" @click="mobileOpen = false"><HubIcon name="collapse" :size="14" /></button>
          <HubAvatar :initials="person.initials" :hue="person.hue" size="sm" /><span class="flex-1 text-sm font-semibold">{{ person.name }}</span>
          <button class="text-xs text-ink/45 hover:text-coral" @click="toast('Report sent to the team')">Report</button>
          <button class="text-xs text-ink/45 hover:text-coral" @click="toast(`${person.name.split(' ')[0]} blocked`)">Block</button>
        </div>
        <div ref="pane" class="min-h-0 flex-1 space-y-2 overflow-y-auto p-5">
          <p v-if="!cur.msgs.length" class="py-10 text-center text-sm text-ink/45">Start the conversation with {{ person.name.split(' ')[0] }}.</p>
          <TransitionGroup enter-from-class="opacity-0 translate-y-3 scale-95" enter-active-class="transition duration-400 ease-[cubic-bezier(.22,1,.36,1)]">
            <div v-for="(m, i) in cur.msgs" :key="cur.id + i" class="flex" :class="m.me ? 'justify-end' : ''">
              <div class="max-w-[75%] rounded-2xl px-4 py-2.5 text-[15px]" :class="m.me ? 'rounded-br-md bg-ink text-white' : 'rounded-bl-md bg-paper'">{{ m.text }}<span class="ml-2 text-[10px] opacity-50">{{ m.time }}</span></div>
            </div>
          </TransitionGroup>
          <p v-if="cur.msgs.at(-1)?.me" class="text-right text-[11px] text-ink/40">Seen</p>
        </div>
        <form class="flex gap-2 border-t border-ink/[.07] p-3" @submit.prevent="send">
          <input v-model="text" class="field" :placeholder="`Message ${person.name.split(' ')[0]}`">
          <button class="btn btn-ink shrink-0" aria-label="Send"><HubIcon name="send" :size="16" /></button>
        </form>
      </section>
    </div>
  </div>
</template>
