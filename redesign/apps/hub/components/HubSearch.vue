<script setup lang="ts">
// Search the whole Hub: people, projects, rooms, problems and opportunities. Opens with "/" or Ctrl/Cmd+K.
const open = useState('search-open', () => false)
const q = ref(''); const res = ref<any>(null); const busy = ref(false); const sel = ref(0)
const input = ref<HTMLInputElement>()
let t: ReturnType<typeof setTimeout>
watch(q, v => {
  clearTimeout(t)
  if (v.trim().length < 2) { res.value = null; return }
  t = setTimeout(async () => { busy.value = true; try { res.value = (await api('search', { query: { q: v.trim() } })).data } catch { res.value = null } finally { busy.value = false; sel.value = 0 } }, 250)
})
import { navFor } from '~/data/nav'
const { user } = useAuth()
// Pages in your own sidebar come first, so search also works as "jump to".
const pages = computed(() => { const t = q.value.trim().toLowerCase(); if (!t) return []; const n = navFor(user.value?.role); return [...(n.home ? [n.home] : []), ...n.groups.flatMap(g => g.items), { to: '/profile', label: 'Your profile' }, { to: '/settings', label: 'Settings' }].filter(i => i.label.toLowerCase().includes(t)).slice(0, 4).map(i => ({ kind: 'Page', title: i.label, sub: '', to: i.to, id: i.to })) })
const rows = computed(() => {
  const r = res.value
  return [...pages.value, ...(!r ? [] : [
    ...(r.people ?? []).map((p: any) => ({ kind: 'Person', title: fullName(p), sub: p.what_building || p.department || roleLabel(p.role), to: `/members/${p.id}`, id: p.id })),
    ...(r.projects ?? []).map((p: any) => ({ kind: 'Project', title: p.name, sub: [p.owner_first, p.owner_last].filter(Boolean).join(' ') || p.summary, to: '/directory', id: p.id })),
    ...(r.rooms ?? []).map((p: any) => ({ kind: 'Room', title: `# ${p.name}`, sub: p.description, to: `/community?room=${p.id}`, id: p.id })),
    ...(r.problems ?? []).map((p: any) => ({ kind: 'Problem', title: p.title, sub: p.sector, to: '/problems', id: p.id })),
    ...(r.opportunities ?? []).map((p: any) => ({ kind: 'Opportunity', title: p.title, sub: p.organisation, to: `/opportunities?open=${p.id}`, id: p.id })),
  ])]
})
function go(r: any) { open.value = false; q.value = ''; navigateTo(r.to) }
function key(e: KeyboardEvent) {
  const typing = /input|textarea|select/i.test((e.target as HTMLElement)?.tagName) || (e.target as HTMLElement)?.isContentEditable
  if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) { e.preventDefault(); open.value = true; nextTick(() => input.value?.focus()) }
  else if (open.value && e.key === 'Escape') open.value = false
}
function nav(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') { e.preventDefault(); sel.value = Math.min(rows.value.length - 1, sel.value + 1) }
  else if (e.key === 'ArrowUp') { e.preventDefault(); sel.value = Math.max(0, sel.value - 1) }
  else if (e.key === 'Enter' && rows.value[sel.value]) go(rows.value[sel.value])
}
watch(open, o => o && nextTick(() => input.value?.focus()))
onMounted(() => addEventListener('keydown', key)); onBeforeUnmount(() => removeEventListener('keydown', key))
</script>
<template>
  <Teleport to="body">
    <Transition enter-from-class="opacity-0" leave-to-class="opacity-0" enter-active-class="transition duration-200" leave-active-class="transition duration-150">
      <div v-if="open" class="fixed inset-0 z-50 grid place-items-start bg-ink/40 p-4 pt-[12vh] backdrop-blur-sm" @click.self="open = false">
        <div class="mx-auto w-full max-w-xl overflow-hidden rounded-3xl bg-white shadow-2xl" role="dialog" aria-label="Search the Hub">
          <label class="flex items-center gap-3 border-b border-ink/10 px-5"><HubIcon name="search" :size="18" class="text-ink/40" />
            <input ref="input" v-model="q" class="h-14 flex-1 bg-transparent outline-none" placeholder="Search people, projects, rooms, problems, opportunities" @keydown="nav">
            <kbd class="rounded-md bg-paper px-2 py-0.5 text-xs text-ink/50">Esc</kbd>
          </label>
          <div class="max-h-[55vh] overflow-y-auto p-2">
            <p v-if="!q.trim()" class="p-4 text-sm text-ink/50">Type at least 2 letters. Tip: press <kbd class="rounded bg-paper px-1.5">/</kbd> anywhere to search.</p>
            <p v-else-if="q.trim().length < 2 && !rows.length" class="p-4 text-sm text-ink/50">Keep typing…</p>
            <div v-else-if="busy && !rows.length" class="grid gap-1 p-1" aria-busy="true"><div v-for="i in 4" :key="i" class="flex items-center gap-3 p-3"><span class="skel h-3 w-20" /><span class="grid flex-1 gap-1.5"><span class="skel h-3.5" :style="{ width: `${60 - i * 8}%` }" /><span class="skel h-3 w-1/3" /></span></div></div>
            <p v-else-if="!rows.length" class="p-4 text-sm text-ink/50">Nothing found for “{{ q }}”.</p>
            <button v-for="(r, i) in rows" :key="r.kind + r.id" class="flex w-full items-center gap-3 rounded-2xl p-3 text-left transition" :class="i === sel ? 'bg-mint/60' : 'hover:bg-paper'" @mouseenter="sel = i" @click="go(r)">
              <span class="w-24 shrink-0 text-[11px] font-medium uppercase tracking-[.12em] text-ink/40">{{ r.kind }}</span>
              <span class="min-w-0 flex-1"><span class="block truncate text-sm font-medium">{{ r.title }}</span><span v-if="r.sub" class="block truncate text-xs text-ink/50">{{ r.sub }}</span></span>
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
