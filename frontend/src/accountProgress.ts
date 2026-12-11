import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ApiError, saveAccountProgress } from './api'
import type { Account, ProgressPatch } from './api'
import type { Position, State } from './types'

function progressPatch(saved: State, current: State): ProgressPatch {
  const patch: ProgressPatch = {}
  if (saved.settings !== current.settings) {
    patch.settings = Object.fromEntries(
      Object.entries(current.settings).filter(([key, value]) => value !== saved.settings[key as keyof State['settings']]),
    )
  }
  const days = Object.entries(current.days).filter(([key, day]) => day !== saved.days[key])
  if (days.length) patch.days = Object.fromEntries(days)
  const positions: NonNullable<ProgressPatch['positions']> = {}
  for (const [id, position] of Object.entries(current.positions)) {
    const previous = saved.positions[id]
    if (previous === position) continue
    const { highlights, ...reading } = position
    const changes: NonNullable<ProgressPatch['positions']>[string] = Object.fromEntries(
      Object.entries(reading).filter(([key, value]) => value !== previous?.[key as keyof Position]),
    )
    if (highlights !== previous?.highlights) {
      const entries: NonNullable<typeof changes.highlights> = {}
      for (const [key, highlight] of Object.entries(highlights ?? {})) {
        if (highlight !== previous?.highlights?.[key]) entries[key] = highlight
      }
      for (const key of Object.keys(previous?.highlights ?? {})) {
        if (!highlights?.[key]) entries[key] = null
      }
      if (Object.keys(entries).length) changes.highlights = entries
    }
    if (Object.keys(changes).length) positions[id] = changes
  }
  if (Object.keys(positions).length) patch.positions = positions
  if (saved.last !== current.last) patch.last = current.last
  return patch
}

export function useAccountProgress(account: Account | null, state: State, onExpired: () => void) {
  const [syncError, setSyncError] = useState(false)
  const saved = useRef(state)
  const latest = useRef(state)
  const request = useRef<Promise<void> | null>(null)
  useLayoutEffect(() => { latest.current = state }, [state])

  const flush = useCallback(async (leaving = false) => {
    if (!account) return
    while (request.current) await request.current
    const snapshot = latest.current
    if (snapshot === saved.current) return
    const patch = progressPatch(saved.current, snapshot)
    if (!Object.keys(patch).length) return
    const pending = saveAccountProgress(account, patch, leaving)
    request.current = pending
    try {
      await pending
      saved.current = snapshot
      setSyncError(false)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onExpired()
      setSyncError(true)
      if (!leaving) throw error
    } finally {
      if (request.current === pending) request.current = null
    }
  }, [account, onExpired])

  useEffect(() => {
    if (!account) return
    const timer = window.setInterval(() => { void flush().catch(() => {}) }, 1000)
    const onHide = () => {
      if (document.visibilityState === 'hidden') void flush(true).catch(() => {})
    }
    const onPageHide = () => { void flush(true).catch(() => {}) }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', onPageHide)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', onPageHide)
    }
  }, [account, flush])
  return { flush, syncError }
}
