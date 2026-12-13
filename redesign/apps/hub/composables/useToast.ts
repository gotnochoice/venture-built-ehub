export function useToast() {
  const msg = useState<{ id: number; text: string } | null>('toast', () => null)
  return (text: string) => { msg.value = { id: Date.now(), text } }
}
