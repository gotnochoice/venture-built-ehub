// Which chapter and cohort an admin page is working on. Super admins pick a chapter; chapter admins are fixed to their own.
// The choice is remembered on this device and shared by every admin page.
export function useAdminScope() {
  const { user } = useAuth()
  const isSuper = computed(() => user.value?.role === 'super_admin')
  const chapters = useHubData('admin-chapters', () => api('chapters').then(r => r.data ?? []), [] as any[])
  const chapterId = useState<string>('admin-chapter', () => (import.meta.client && localStorage.getItem('vb-admin-chapter')) || '')
  const cohortId = useState<string>('admin-cohort', () => (import.meta.client && localStorage.getItem('vb-admin-cohort')) || '')
  // A chapter admin always works in their own chapter; a super admin starts on the first chapter.
  watchEffect(() => {
    if (!isSuper.value && user.value?.chapterId) chapterId.value = user.value.chapterId
    else if (!chapterId.value && chapters.data.value.length) chapterId.value = chapters.data.value[0].id
  })
  const cohorts = useState<any[]>('admin-cohorts', () => []); const cohortsLoading = useState('admin-cohorts-loading', () => false)
  async function loadCohorts(id = chapterId.value) {
    if (import.meta.client) localStorage.setItem('vb-admin-chapter', id || '')
    if (!id) { cohorts.value = []; return }
    cohortsLoading.value = true
    try { cohorts.value = (await api('cohorts', { query: { chapterId: id } })).data ?? [] } catch { cohorts.value = [] } finally { cohortsLoading.value = false }
    if (!cohorts.value.some(c => c.id === cohortId.value)) cohortId.value = (cohorts.value.find(c => c.kind === 'program') ?? cohorts.value[0])?.id ?? ''
  }
  watch(chapterId, id => loadCohorts(id), { immediate: true })
  watch(cohortId, id => { if (import.meta.client) localStorage.setItem('vb-admin-cohort', id || '') })
  const chapter = computed(() => chapters.data.value.find((c: any) => c.id === chapterId.value))
  const cohort = computed(() => cohorts.value.find(c => c.id === cohortId.value))
  return { isSuper, chapters, chapterId, chapter, cohorts, cohortsLoading, cohortId, cohort, reloadCohorts: () => loadCohorts() }
}
