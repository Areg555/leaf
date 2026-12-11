import type { Policy, Format } from './types'
export async function fetchPolicy(): Promise<Policy> {
  const r = await fetch('/api/config', { signal: AbortSignal.timeout(4000) })
  if (!r.ok) throw new Error('Backend unavailable')
  return r.json()
}
export async function validateImport(format: Format, size: number): Promise<string | null> {
  let response: Response
  try {
    response = await fetch('/api/books/validate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({format, size}), signal: AbortSignal.timeout(3000) })
  } catch { return null } // Local file validation is performed independently even when offline.
  if (response.status === 400) {
    const body = await response.json().catch(() => ({}))
    return body.error || 'Unsupported file.'
  }
  return null
}
