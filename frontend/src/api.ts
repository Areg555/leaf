import type { Book, Format, PdfHighlight, Policy, Position, Settings, State } from './types'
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

export type Account = { id: string; username: string }

export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}

async function accountRequest(path: string, options: RequestInit = {}, account?: Account) {
  const headers = new Headers(options.headers)
  if (options.method && options.method !== 'GET') headers.set('X-Leaf-Request', '1')
  if (account) headers.set('X-Leaf-Account', account.id)
  const response = await fetch('/api' + path, { ...options, headers })
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    throw new ApiError(body?.error || 'The Leaf server could not complete this request.', response.status)
  }
  return response
}

export async function getSession(): Promise<Account | null> {
  return (await (await accountRequest('/auth/session', { signal: AbortSignal.timeout(4000) })).json()).user
}

export async function authenticate(mode: 'login' | 'register', username: string, password: string): Promise<Account> {
  return (await (await accountRequest('/auth/' + mode, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }), signal: AbortSignal.timeout(10000),
  })).json()).user
}

export async function signOut(account: Account) {
  await accountRequest('/auth/logout', { method: 'POST', signal: AbortSignal.timeout(5000) }, account)
}

export async function getLibrary(account: Account): Promise<{ books: Book[]; state: State }> {
  return (await accountRequest('/library', { signal: AbortSignal.timeout(5000) }, account)).json()
}

export async function uploadAccountBook(account: Account, book: Book, file: File): Promise<Book> {
  const body = new FormData()
  body.set('file', file)
  body.set('title', book.title)
  body.set('style', book.style)
  body.set('type', book.type)
  body.set('total', String(book.total))
  return (await accountRequest('/library/books/' + book.id, { method: 'PUT', body }, account)).json()
}

export async function readAccountBook(account: Account, book: Book) {
  const response = await accountRequest('/library/books/' + book.id + '/content', {}, account)
  return book.type === 'TXT' ? response.text() : response.blob()
}

export async function deleteAccountBook(account: Account, id: string) {
  await accountRequest('/library/books/' + id, { method: 'DELETE' }, account)
}

export type ProgressPatch = {
  settings?: Partial<Settings>
  positions?: Record<string, Partial<Omit<Position, 'highlights'>> & {
    highlights?: Record<string, PdfHighlight | null>
  }>
  days?: State['days']
  last?: State['last']
}

export async function saveAccountProgress(account: Account, patch: ProgressPatch, leaving: boolean) {
  await accountRequest('/library/progress', {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch), keepalive: leaving,
    signal: leaving ? undefined : AbortSignal.timeout(5000),
  }, account)
}
