import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { speechChunks } from '../narration'

const synth = window.speechSynthesis
export const canListen = !!synth && typeof SpeechSynthesisUtterance !== 'undefined'

export function useDeviceVoices() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (!canListen) return
    function refresh() {
      const list = synth.getVoices().filter(voice => voice.localService)
      setVoices(list)
      if (list.length) setReady(true)
    }
    refresh()
    synth.addEventListener('voiceschanged', refresh)
    const timeout = window.setTimeout(() => { refresh(); setReady(true) }, 2500)
    return () => {
      synth.removeEventListener('voiceschanged', refresh)
      clearTimeout(timeout)
    }
  }, [])
  return { voices, ready }
}

type Speech = {
  id: string
  text: string
  voice?: SpeechSynthesisVoice
  rate: number
  playing: boolean
  onEnd: () => void
  onError: (message: string) => void
}

export function useNarrator({ id, text, voice, rate, playing, onEnd, onError }: Speech) {
  const current = useRef<SpeechSynthesisUtterance | null>(null)
  const callbacks = useRef({ onEnd, onError })
  useLayoutEffect(() => { callbacks.current = { onEnd, onError } })

  // A paused utterance can be resumed in place. A seek or voice change invalidates it.
  useEffect(() => () => {
    if (!current.current) return
    current.current = null
    if (synth.paused) synth.resume()
    synth.cancel()
  }, [id, text, voice, rate])

  useEffect(() => {
    if (!canListen || !voice || !text) return
    if (!playing) {
      if (current.current) synth.pause()
      return
    }
    if (current.current) {
      synth.resume()
      return
    }
    const selectedVoice = voice
    const chunks = speechChunks(text)
    function speak(index: number) {
      const utterance = new SpeechSynthesisUtterance(chunks[index])
      current.current = utterance
      utterance.voice = selectedVoice
      utterance.lang = selectedVoice.lang
      utterance.rate = rate
      utterance.onend = () => {
        if (current.current !== utterance) return
        current.current = null
        if (index + 1 < chunks.length) speak(index + 1)
        else callbacks.current.onEnd()
      }
      function fail() {
        if (current.current !== utterance) return
        current.current = null
        callbacks.current.onError('Playback stopped. Try another voice or press play again.')
      }
      utterance.onerror = fail
      try {
        synth.speak(utterance)
        if (synth.paused) synth.resume()
      } catch { fail() }
    }
    speak(0)
  }, [id, text, voice, rate, playing])
}
