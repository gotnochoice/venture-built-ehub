<script setup lang="ts">
// Pops a celebration on screen, with confetti: a new Club badge, a confirmed level, the Club certificate.
// For Club members it also checks for newly earned badges as they move around the Hub (at most once every 45 seconds),
// and remembers on this device which badges they have already been shown.
const { queue, show, next } = useCelebrate()
const { user } = useAuth()
const route = useRoute()
const cur = computed(() => queue.value[0] ?? null)
const pieces = computed(() => cur.value ? Array.from({ length: 70 }, (_, i) => ({
  left: Math.random() * 100, delay: Math.random() * 0.6, dur: 2.2 + Math.random() * 1.6, rot: Math.random() * 720 - 360, drift: Math.random() * 160 - 80,
  color: ['#00B464', '#F2C46D', '#8FD3F4', '#FF8A73', '#0B1F17'][i % 5], w: 6 + Math.random() * 6, round: i % 3 === 0,
})) : [])

let last = 0
async function check() {
  if (user.value?.role !== 'club_member' || Date.now() - last < 45000) return
  last = Date.now()
  let d: any; try { d = (await api('awards')).data } catch { return }
  if (!d) return
  const key = `vb-badges-seen:${user.value.id}`
  const earned: any[] = d.badges.filter((b: any) => b.earned)
  const raw = localStorage.getItem(key)
  localStorage.setItem(key, JSON.stringify(earned.map(b => b.key)))
  if (raw === null) {   // first time on this device: one welcome for everything already earned
    if (earned.length) show({ icon: '🏅', title: `You’ve earned ${earned.length} badge${earned.length === 1 ? '' : 's'}!`, text: earned.slice(0, 6).map(b => `${b.group === 'module' ? '' : b.icon + ' '}${b.name}`).join(' · '), to: '/progress', cta: 'See your badges' })
    return
  }
  const seen = new Set<string>(JSON.parse(raw || '[]'))
  earned.filter(b => !seen.has(b.key)).forEach(b => show(b.key === 'graduate'
    ? { icon: '🎓', title: 'You graduated from the Club!', text: 'All 9 modules done. Your certificate is ready to share on LinkedIn.', to: d.certificate ? `/certificate/${d.certificate.code}` : '/progress', cta: 'See your certificate' }
    : { icon: b.group === 'module' ? `M${b.key.split('-')[1]}` : b.icon, title: `New badge: ${b.name}`, text: b.how, to: '/progress', cta: 'See all your badges' }))
}
onMounted(() => setTimeout(check, 1500))
watch(() => route.path, () => setTimeout(check, 800))
function go() { const to = cur.value?.to; next(); if (to) navigateTo(to) }
</script>

<template>
  <Teleport to="body">
    <Transition enter-from-class="opacity-0" leave-to-class="opacity-0" enter-active-class="transition duration-300" leave-active-class="transition duration-200">
      <div v-if="cur" :key="cur.title" class="fixed inset-0 z-[80] grid place-items-center overflow-hidden bg-ink/50 p-4 backdrop-blur-sm" @click.self="next()">
        <span v-for="(p, i) in pieces" :key="i" class="confetti" :style="{ left: p.left + '%', background: p.color, width: p.w + 'px', height: (p.round ? p.w : p.w * 1.8) + 'px', borderRadius: p.round ? '50%' : '2px',
          animationDelay: p.delay + 's', animationDuration: p.dur + 's', '--rot': p.rot + 'deg', '--drift': p.drift + 'px' }" />
        <div class="pop relative w-full max-w-sm rounded-[28px] bg-white p-8 text-center shadow-2xl" role="dialog" aria-modal="true" :aria-label="cur.title">
          <div class="badge mx-auto grid size-24 place-items-center rounded-full bg-brand text-4xl font-semibold ring-8 ring-mint">{{ cur.icon }}</div>
          <p class="mt-6 text-2xl font-semibold tracking-tight">{{ cur.title }}</p>
          <p v-if="cur.text" class="mt-2 text-sm text-ink/65">{{ cur.text }}</p>
          <div class="mt-6 flex flex-col gap-2">
            <button v-if="cur.to" class="btn btn-ink w-full justify-center" @click="go">{{ cur.cta || 'Open' }}</button>
            <button class="btn btn-line w-full justify-center" @click="next()">{{ queue.length > 1 ? 'Next' : 'Keep going' }}</button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.pop { animation: pop .6s cubic-bezier(.22, 1.4, .36, 1); }
.badge { animation: spin .9s cubic-bezier(.22, 1.4, .36, 1) .15s both; }
@keyframes pop { from { transform: translateY(30px) scale(.85); opacity: 0; } }
@keyframes spin { from { transform: scale(.3) rotate(-180deg); opacity: 0; } }
.confetti { position: absolute; top: -20px; animation: fall linear forwards; pointer-events: none; }
@keyframes fall { to { transform: translate(var(--drift), 105vh) rotate(var(--rot)); opacity: .9; } }
@media (prefers-reduced-motion: reduce) { .confetti { display: none } .pop, .badge { animation: none } }
</style>
