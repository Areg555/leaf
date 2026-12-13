import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { requestHeaders } from '../api'
import { speechChunks, type Sentence } from '../narration'

type Clip = { text: string; paragraph: boolean; voice: string }

function prepare(clip: Clip) {
  const controller = new AbortController()
  const headers = requestHeaders()
  headers.set('Content-Type', 'application/json')
  const result = fetch('/api/narrate', {
    method: 'POST',
    headers,
    signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]),
    body: JSON.stringify(clip),
  }).then(response => response.ok && response.headers.get('content-type')?.startsWith('audio/wav')
    ? response.blob() : null).catch(() => null)
  return { clip, result, controller }
}

type Props = {
  id: string
  sentence?: Sentence
  next?: Sentence
  voice?: string
  playing: boolean
  rate: number
  onEnd: () => void
  onError: () => void
}

export function useStoryNarrator(props: Props) {
  const { id, sentence, voice, playing, rate } = props
  const [loading, setLoading] = useState(false)
  const latest = useRef(props)
  const [attempt, setAttempt] = useState(0)
  const failed = useRef(false)
  const player = useRef<HTMLAudioElement | null>(null)
  const upcoming = useRef<ReturnType<typeof prepare> | null>(null)
  const text = sentence?.text
  const paragraph = sentence?.paragraph
  useLayoutEffect(() => { latest.current = props })

  useEffect(() => () => upcoming.current?.controller.abort(), [])

  useEffect(() => {
    if (!voice || !text) {
      upcoming.current?.controller.abort()
      upcoming.current = null
      setLoading(false)
      return
    }
    failed.current = false
    const audio = new Audio()
    player.current = audio
    let disposed = false
    let url = ''
    let request: ReturnType<typeof prepare> | null = null
    // Keep normal prose together. Only split sentences that exceed the model's input budget.
    const chunks = text.length <= 260 ? [text] : speechChunks(text)
    const clips = chunks.map((part, i) => ({
      text: part, voice, paragraph: i === chunks.length - 1 && !!paragraph,
    }))

    function fail() {
      if (disposed || failed.current) return
      failed.current = true
      setLoading(false)
      latest.current.onError()
    }

    async function playClip(index: number) {
      const clip = clips[index]
      const cached = upcoming.current
      upcoming.current = null
      if (cached && cached.clip.text === clip.text && cached.clip.voice === voice
          && cached.clip.paragraph === clip.paragraph) request = cached
      else {
        cached?.controller.abort()
        request = prepare(clip)
      }
      setLoading(true)
      const blob = await request.result
      if (disposed) return
      if (!blob) return fail()
      if (url) URL.revokeObjectURL(url)
      url = URL.createObjectURL(blob)
      audio.src = url
      audio.playbackRate = latest.current.rate
      audio.onended = () => {
        if (disposed) return
        if (index + 1 < clips.length) void playClip(index + 1)
        else latest.current.onEnd()
      }
      audio.onerror = fail
      audio.onplaying = () => {
        setLoading(false)
        if (upcoming.current) return
        const next = latest.current.next
        const following = clips[index + 1] ?? (next && {
          voice: clip.voice, text: next.text, paragraph: !!next.paragraph,
        })
        if (following && following.text.length <= 260) upcoming.current = prepare(following)
      }
      if (latest.current.playing) void audio.play().catch(() => { if (latest.current.playing) fail() })
      else setLoading(false)
    }

    void playClip(0)
    return () => {
      disposed = true
      request?.controller.abort()
      player.current = null
      audio.onplaying = audio.onerror = audio.onended = null
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
      if (url) URL.revokeObjectURL(url)
    }
  }, [id, text, paragraph, voice, attempt])

  useEffect(() => {
    if (playing && failed.current) {
      setAttempt(previous => previous + 1)
      return
    }
    const audio = player.current
    if (!audio?.src) return
    audio.playbackRate = rate
    if (!playing) audio.pause()
    else if (audio.paused) void audio.play().catch(() => {
      if (audio === player.current && latest.current.playing) latest.current.onError()
    })
  }, [playing, rate])

  return loading
}
