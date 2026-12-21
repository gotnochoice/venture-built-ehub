/**
 * Submits the marketing forms to the same application pipeline the live site uses
 * (club/api/*, served same-origin through the project's /api rewrite; in dev the
 * club API runs locally on port 3000 per club/README.md).
 */
const CLUB_DEV_BASE = 'http://localhost:3000'

export function apiBase() {
  return import.meta.dev ? CLUB_DEV_BASE : ''
}

/** Reads the fetch body, normalising server errors to one message string. */
async function asData(res: Response): Promise<any> {
  const body = await res.json().catch(() => null)
  if (!res.ok) throw new Error(body?.error || 'The application backend refused to answer. Try again in a moment.')
  return body
}

export async function postForm(path: string, payload: Record<string, any>) {
  return asData(await fetch(`${apiBase()}/api${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }))
}

/** Uploads one PDF through the club API's upload endpoint and returns its public URL. */
export async function uploadPdf(file: File): Promise<string> {
  const dataBase64 = await new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '')
    r.onerror = () => reject(new Error(`Could not read ${file.name}. Try again.`))
    r.readAsDataURL(file)
  })
  const data = await asData(await fetch(`${apiBase()}/api/upload`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename: file.name, contentType: 'application/pdf', dataBase64 }),
  }))
  return data.url
}
