<script setup lang="ts">
// Check student work: the queue of pending submissions, oldest first. Give a mark out of 10, leave feedback,
// then approve it or send it back. Super admins see every chapter's queue and can narrow it to the picked chapter.
const toast = useToast()
const { isSuper, chapterId, chapter } = useAdminScope()
const queue = useHubData('admin-review-queue', () => api('submissions', { query: { queue: 1 } }).then(r => r.data ?? []), [] as any[])
const onlyChapter = ref(false)
const shown = computed(() => !isSuper.value || !onlyChapter.value ? queue.data.value : queue.data.value.filter((s: any) => s.chapter_id === chapterId.value))

// Per submission: the chosen mark, the feedback, a note under the buttons, and whether it is saving.
const form = reactive<Record<string, { mark: string; comment: string; note: string; busy: boolean }>>({})
watch(() => queue.data.value, list => { for (const s of list) form[s.id] ??= { mark: '', comment: '', note: '', busy: false } }, { immediate: true })
const f = (id: string) => form[id] ?? { mark: '', comment: '', note: '', busy: false }
const MARKS = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]
const marksFor = (s: any) => s.kind === 'lesson' ? MARKS.slice(5) : MARKS
const outOf = (s: any) => s.kind === 'lesson' ? 5 : 10
const weekLabel = (n: number) => n === 99 ? 'Final' : `Week ${pad2(n)}`

async function decide(s: any, status: 'approved' | 'needs_revision') {
  const x = f(s.id)
  if (status === 'approved' && x.mark === '' && s.kind !== 'lesson') { x.note = 'Choose a mark out of 10 before you approve.'; return }
  x.busy = true; x.note = ''
  try {
    await api('reviews', { method: 'POST', body: { submissionId: s.id, status, comment: x.comment.trim() || null, mark: x.mark === '' ? null : Number(x.mark) } })
    toast(status === 'approved' ? `Approved ${fullName(s)}’s work` : `Sent back to ${fullName(s)}`)
    delete form[s.id]; queue.refresh()
  } catch (e: any) { x.note = e.message; toast(e.message) } finally { if (form[s.id]) x.busy = false }
}
onMounted(() => { if (queue.status.value === 'ready') queue.refresh() })
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Check student work" lede="Pending submissions in your chapter, oldest first. Score it, leave feedback, and resolve it.">
      <button class="btn btn-sm btn-line" :disabled="queue.status.value === 'loading'" @click="queue.refresh()">Refresh</button>
    </HubHead>

    <AdminScope :cohort="false">
      <div v-if="isSuper" class="tabs" role="tablist">
        <button class="tab" role="tab" :aria-selected="!onlyChapter" @click="onlyChapter = false">All chapters</button>
        <button class="tab" role="tab" :aria-selected="onlyChapter" @click="onlyChapter = true">Only {{ chapter?.name ?? 'this chapter' }}</button>
      </div>
      <span class="chip">{{ shown.length }} waiting</span>
    </AdminScope>

    <HubState skeleton="list" :status="queue.status.value" :error="queue.error.value" :empty="!shown.length" empty-text="Nothing pending right now." :rows="4" @retry="queue.refresh()">
      <div class="grid gap-3">
        <article v-for="s in shown" :key="s.id" class="card min-w-0 overflow-hidden p-5 md:p-6">
          <div class="flex flex-wrap items-start gap-3">
            <HubAvatar :initials="initialsOf(fullName(s))" :hue="hueOf(s.student_id)" />
            <div class="min-w-0 flex-1 basis-52">
              <h2 class="break-words font-semibold">{{ fullName(s) }}</h2>
              <p class="break-words text-sm text-ink/55">{{ weekLabel(s.week_number) }} · {{ s.assignment_title }} · {{ s.resubmitted ? 'handed in again' : 'submitted' }} {{ ago(s.updated_at || s.created_at) }}</p>
            </div>
            <span class="chip" :class="s.status === 'in_review' ? 'bg-sky' : s.resubmitted ? 'bg-mint' : 'bg-sand'">{{ s.status === 'in_review' ? 'In review' : s.resubmitted ? (s.versions?.length ? `Resubmitted · version ${s.versions.length + 1}` : 'Resubmitted') : 'Submitted' }}</span>
          </div>

          <p v-if="s.content" class="mt-4 whitespace-pre-wrap break-words [overflow-wrap:anywhere] rounded-2xl bg-paper p-4 text-sm leading-relaxed">{{ s.content }}</p>
          <a v-if="s.file_url" :href="s.file_url" target="_blank" rel="noopener" class="btn btn-sm btn-line mt-3"><HubIcon name="doc" :size="14" /> View uploaded file ↗</a>
          <HubVersions :versions="s.versions" />

          <div class="mt-4 grid gap-4 md:grid-cols-[240px_1fr]">
            <label class="fld">Mark out of {{ outOf(s) }} <span class="font-normal text-ink/45">{{ s.kind === 'lesson' ? '(for the written answer, optional)' : '(needed to approve)' }}</span>
              <select v-model="f(s.id).mark"><option value="">Choose a mark</option><option v-for="n in marksFor(s)" :key="n" :value="String(n)">{{ n }} out of {{ outOf(s) }}</option></select>
              <small v-if="s.kind === 'lesson'" class="font-normal text-ink/45">A Club lesson handed in again after you sent it back. The test is marked by the hub.</small>
              <small v-else class="font-normal text-ink/45">Each week is worth 10: the marks of its assignments are averaged. A late hand-in loses 4 marks automatically.</small>
            </label>
            <label class="fld">Feedback<textarea v-model="f(s.id).comment" rows="3" placeholder="What's working, what needs to change..." /></label>
          </div>

          <div class="mt-4 flex flex-wrap items-center gap-2">
            <button class="btn btn-sm btn-ink" :disabled="f(s.id).busy" @click="decide(s, 'approved')">{{ f(s.id).busy ? 'Saving…' : 'Approve' }}</button>
            <button class="btn btn-sm btn-line" :disabled="f(s.id).busy" @click="decide(s, 'needs_revision')">Needs revision</button>
            <p v-if="f(s.id).note" class="text-sm text-red-700">{{ f(s.id).note }}</p>
          </div>
        </article>
      </div>
    </HubState>
  </div>
</template>
