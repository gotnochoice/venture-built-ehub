<script setup lang="ts">
const toast = useToast()
const news = useHubData('announcements', () => api('announcements').then(r => r.data), [] as any[])
const show = ref<'all' | 'updates' | 'questions'>('all')
const root = ref<HTMLElement>(); useReveal(root, () => [news.status.value, show.value])
const list = computed(() => news.data.value.filter((a: any) => show.value === 'all' || (show.value === 'questions') === !!a.question))
const openQuestions = computed(() => news.data.value.filter((a: any) => a.question && !a.my_choice).length)
async function vote(a: any, choice: string) {
  try { await api('announcements', { method: 'POST', body: { action: 'answer', id: a.id, choice } }); a.my_choice = choice; toast('Answer saved') } catch (e: any) { toast(e.message) }
}
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Announcements" title="News from the Venture Built team" lede="Updates for the whole Cohort and Club, and quick questions the team needs you to answer." />
    <div class="grid items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside class="space-y-4 lg:sticky lg:top-8">
        <div class="card p-2" role="tablist" aria-label="Show">
          <button v-for="t in (['all', 'updates', 'questions'] as const)" :key="t" role="tab" :aria-selected="show === t" class="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm capitalize transition" :class="show === t ? 'bg-mint/60 font-medium' : 'hover:bg-paper'" @click="show = t">
            {{ t === 'all' ? 'Everything' : t }}
            <span v-if="t === 'questions' && openQuestions" class="grid min-w-5 place-items-center rounded-full bg-coral px-1.5 text-[10px] font-semibold">{{ openQuestions }}</span>
          </button>
        </div>
        <div class="rounded-[22px] bg-white/60 p-4 text-sm text-ink/60 ring-1 ring-ink/[.06]">
          <p class="font-medium text-ink">What lives where</p>
          <p class="mt-2">Team news is here.</p>
          <p class="mt-1">Feedback on your hand-ins is in <NuxtLink to="/curriculum?tab=assignment" class="underline">Curriculum</NuxtLink>.</p>
          <p class="mt-1">Replies and requests are in <NuxtLink to="/messages" class="underline">Messages</NuxtLink> and the <NuxtLink to="/directory" class="underline">Directory</NuxtLink>.</p>
        </div>
      </aside>
      <HubState skeleton="list" :status="news.status.value" :error="news.error.value" :empty="!list.length" :empty-text="show === 'questions' ? 'No questions from the team right now.' : 'No announcements yet.'" :rows="3" @retry="news.refresh()">
        <ol class="space-y-3">
          <li v-for="a in list" :key="a.id" data-r>
            <article class="card grid gap-x-6 gap-y-3 p-6 sm:grid-cols-[96px_minmax(0,1fr)]">
              <div class="flex items-center gap-2 sm:block">
                <p class="label-mono text-ink/45">{{ fmtDate(a.created_at) }}</p>
                <span class="chip sm:mt-2" :class="a.question ? 'bg-coral/50' : 'bg-sky'">{{ a.question ? 'Question' : 'Update' }}</span>
              </div>
              <div class="min-w-0">
                <h2 class="text-xl font-semibold leading-snug tracking-tight">{{ a.title }}</h2>
                <p class="mt-0.5 text-xs text-ink/45">From {{ fullName(a) }}</p>
                <p class="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-ink/70">{{ a.body }}</p>
                <a v-if="a.link" :href="a.link" class="btn btn-sm btn-ink mt-4">Open <HubIcon name="arrow" :size="14" /></a>
                <div v-if="a.question" class="mt-4 rounded-2xl bg-paper p-4">
                  <p class="text-sm font-medium">{{ a.question }}</p>
                  <div class="mt-3 flex flex-wrap gap-2">
                    <button v-for="o in a.options" :key="o" class="h-10 rounded-full px-5 text-sm font-medium transition" :class="a.my_choice === o ? 'bg-brand' : 'bg-white hover:bg-mint'" @click="vote(a, o)">{{ o }}<span v-if="a.my_choice === o"> ✓</span></button>
                  </div>
                </div>
              </div>
            </article>
          </li>
        </ol>
      </HubState>
    </div>
  </div>
</template>
