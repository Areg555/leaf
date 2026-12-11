import { useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError, authenticate } from '../api'
import type { Account } from '../api'
import { Icon } from './Shared'

export function AccountScreen({ onAccount, onGuest, notice }: {
  onAccount: (account: Account) => void
  onGuest: () => void
  notice: string
}) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const fields = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      onAccount(await authenticate(mode, String(fields.get('username')), String(fields.get('password'))))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not reach Leaf. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const registering = mode === 'register'
  const title = registering ? 'Create your account' : 'Log in to Leaf'

  return <main className="account-page">
    <section className="panel account-panel" aria-labelledby="account-title">
      <div className="brand"><span className="brand-mark"><Icon name="leaf"/></span>leaf.</div>
      <h1 id="account-title">{title}</h1>
      <p>Save your library, reading progress, and streaks to your account.</p>
      <form key={mode} onSubmit={submit}>
        <label htmlFor="username">Username</label>
        <input id="username" name="username" autoComplete="username" required maxLength={32}
          minLength={3} pattern="[A-Za-z0-9_]+" aria-describedby={registering ? 'username-hint' : undefined}/>
        {registering && <small id="username-hint">3–32 letters, numbers, or underscores.</small>}
        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" required maxLength={128}
          minLength={registering ? 8 : undefined}
          autoComplete={registering ? 'new-password' : 'current-password'}/>
        {registering && <small>Use at least 8 characters.</small>}
        {(error || notice) && <p className="account-error" role="alert">{error || notice}</p>}
        <button className="btn" disabled={busy}>{busy ? 'Please wait…' : registering ? 'Register' : 'Log in'}</button>
      </form>
      <div className="account-actions">
        <button className="textlink" disabled={busy} onClick={() => {
          setError('')
          setMode(registering ? 'login' : 'register')
        }}>{registering ? 'Back to login' : 'Create an account'}</button>
        <button className="textlink" disabled={busy} onClick={onGuest}>Continue as guest</button>
      </div>
    </section>
  </main>
}
