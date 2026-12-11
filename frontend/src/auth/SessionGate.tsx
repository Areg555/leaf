import { useCallback, useEffect, useRef, useState } from 'react'
import { getSession, type Account } from '../api'
import { AccountScreen } from '../components/AccountScreen'
import { AccountLibrary } from './AccountLibrary'
import { ReadingLayout } from '../layouts/ReadingLayout'
export default function SessionGate() {
  const [account, setAccount] = useState<Account | null | undefined>(undefined)
  const [guest, setGuest] = useState(false)
  const [notice, setNotice] = useState('')
  const channel = useRef<BroadcastChannel | null>(null)
  useEffect(() => {
    let active = true
    getSession().then(user => {
      if (active) setAccount(user)
    }).catch(() => {
      if (active) setAccount(null)
    })
    const connection = new BroadcastChannel('leaf-auth')
    channel.current = connection
    connection.onmessage = () => {
      setAccount(current => current ? null : current)
      setNotice('Your Leaf session changed in another tab. Log in to continue.')
    }
    return () => { active = false; connection.close(); channel.current = null }
  }, [])

  const expired = useCallback(() => {
    setAccount(null)
    setNotice('Your session has ended. Log in to continue.')
  }, [])
  const signedOut = useCallback(() => {
    setAccount(null)
    channel.current?.postMessage('changed')
  }, [])
  const leaveGuest = useCallback(() => { setGuest(false); setNotice('') }, [])

  if (account === undefined) return <main className="account-page" role="status">Opening Leaf…</main>
  if (account) return <AccountLibrary key={account.id} account={account} onExit={signedOut} onExpired={expired}/>
  if (guest) return <ReadingLayout account={null} onExit={leaveGuest} onExpired={expired}/>
  return <AccountScreen notice={notice} onGuest={() => setGuest(true)} onAccount={user => {
    setNotice('')
    setAccount(user)
    channel.current?.postMessage('changed')
  }}/>
}

