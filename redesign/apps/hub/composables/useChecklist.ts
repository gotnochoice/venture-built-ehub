// The onboarding checklist state from GET /cohortob?status=1. `required` locks the Hub to /checklist until it is submitted.
export function useChecklist() {
  const gate = useState<any>('hub-cob-gate', () => null)
  async function check(force = false) {
    if (gate.value && !force) return gate.value
    try { gate.value = (await api('cohortob', { query: { status: 1 } })).data ?? { required: false } } catch { gate.value = { required: false } }   // never lock anyone out on an error
    return gate.value
  }
  return { gate, check }
}
