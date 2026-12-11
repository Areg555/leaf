import { useEffect, useState } from 'react'
import { ApiError, getLibrary, type Account } from '../api'
import { ReadingLayout } from '../layouts/ReadingLayout'
import type { LibraryData } from '../hooks/useReadingApp'
export function AccountLibrary({ account, onExit, onExpired }: { account: Account; onExit: () => void; onExpired: () => void }) {
  const [data, setData] = useState<LibraryData | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    getLibrary(account).then(library => { if (active) setData(library) }).catch(err => {
      if (!active) return
      if (err instanceof ApiError && err.status === 401) onExpired()
      else setError('Could not load your library. Check the connection and try again.')
    })
    return () => { active = false }
  }, [account, attempt, onExpired])

  if (data) return <ReadingLayout account={account} initial={data} onExit={onExit} onExpired={onExpired}/>
  return <main className="account-page"><section className="panel account-panel">
    {error ? <><p role="alert">{error}</p><button className="btn" onClick={() => {
      setError('')
      setAttempt(value => value + 1)
    }}>Try again</button></> : <p role="status">Loading your library…</p>}
  </section></main>
}

