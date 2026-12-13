import { useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError, authenticate } from '../api'
import type { Account } from '../api'
import { Brand, Icon } from './Shared'
import './AccountScreen.css'

export function AccountScreen({ onAccount, onGuest, notice }: {
  onAccount: (account: Account) => void
  onGuest: () => void
  notice: string
}) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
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
      setError(err instanceof ApiError ? err.message : 'Could not reach Lamphour. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const registering = mode === 'register'
  const title = registering ? 'Create your account' : 'Welcome back'

  return <main className="account-page account-entry">
    <div className="reading-nook">
      <picture>
        <source media="(max-width: 760px)" srcSet="/reading-nook-wide.jpg"/>
        <img src="/reading-nook.jpg" alt="" fetchPriority="high"/>
      </picture>
      <p>Make time for another chapter.</p>
    </div>
    <section className="account-panel" aria-labelledby="account-title">
      <Brand/>
      <h1 id="account-title">{title}</h1>
      <p>{registering ? 'Save your library, reading progress, and streaks.' : 'Log in to pick up where you left off.'}</p>
      <form key={mode} onSubmit={submit}>
        <label htmlFor="username">Username</label>
        <div className="account-field">
          <Icon name="user"/>
          <input id="username" name="username" autoComplete="username" required maxLength={32}
            minLength={3} pattern="[A-Za-z0-9_]+" aria-describedby={registering ? 'username-hint' : undefined}/>
        </div>
        {registering && <small id="username-hint">3–32 letters, numbers, or underscores.</small>}
        <label htmlFor="password">Password</label>
        <div className="account-field">
          <Icon name="lock"/>
          <input id="password" name="password" type={showPassword ? 'text' : 'password'} required maxLength={128}
            minLength={registering ? 8 : undefined} aria-describedby={registering ? 'password-hint' : undefined}
            autoComplete={registering ? 'new-password' : 'current-password'}/>
          <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'}
            onClick={() => setShowPassword(visible => !visible)}>
            <Icon name={showPassword ? 'eyeOff' : 'eye'}/>
          </button>
        </div>
        {registering && <small id="password-hint">Use at least 8 characters.</small>}
        {(error || notice) && <p className="account-error" role="alert">{error || notice}</p>}
        <button className="btn" disabled={busy}>{busy ? 'Please wait…' : registering ? 'Register' : 'Log in'}<Icon name="arrow"/></button>
      </form>
      <div className="account-actions">
        {registering ? 'Already have an account?' : 'New to Lamphour?'}{' '}
        <button className="textlink" disabled={busy} onClick={() => {
          setError('')
          setShowPassword(false)
          setMode(registering ? 'login' : 'register')
        }}>{registering ? 'Back to login' : 'Create an account'}</button>
      </div>
      <div className="account-divider">or</div>
      <button className="btn guest-button" disabled={busy} onClick={onGuest}><Icon name="book"/>Continue as guest</button>
    </section>
  </main>
}
