import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getSession, type Account } from '../api'
import { AccountScreen } from '../components/AccountScreen'
import { AccountLibrary } from './AccountLibrary'
import { ReadingLayout } from '../layouts/ReadingLayout'
export default function SessionGate() {
  const navigate = useNavigate()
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
    if (typeof BroadcastChannel === 'undefined') return () => { active = false }
    // Share sign-out events with tabs opened before the rebrand.
    const connection = new BroadcastChannel('leaf-auth')
    channel.current = connection
    connection.onmessage = () => {
      setAccount(current => current ? null : current)
      setNotice('Your Lamphour session changed in another tab. Log in to continue.')
    }
    return () => { active = false; connection.close(); channel.current = null }
  }, [])

  const expired = useCallback(() => {
    setAccount(null)
    setNotice('Your session has ended. Log in to continue.')
  }, [])
  const signedOut = useCallback(() => {
    setAccount(null)
    navigate('/', { replace: true })
    channel.current?.postMessage('changed')
  }, [navigate])
  const leaveGuest = useCallback(() => {
    setGuest(false)
    setNotice('')
    navigate('/', { replace: true })
  }, [navigate])

  if (account === undefined) return <main className="account-page" role="status">Opening Lamphour…</main>
  if (account) return <AccountLibrary key={account.id} account={account} onExit={signedOut} onExpired={expired}/>
  if (guest) return <ReadingLayout account={null} onExit={leaveGuest} onExpired={expired}/>
  return <AccountScreen notice={notice} onGuest={() => {
    window.scrollTo(0, 0)
    setGuest(true)
  }} onAccount={user => {
    window.scrollTo(0, 0)
    setNotice('')
    setAccount(user)
    channel.current?.postMessage('changed')
  }}/>
}

