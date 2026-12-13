import { useEffect, useLayoutEffect, useState } from 'react'
import type { Book, Position } from '../types'
import { canListen, useDeviceVoices, useNarrator } from '../hooks/useNarrator'
import { useStoryNarrator } from '../hooks/useStoryNarrator'
import { narrationPage } from '../narration'
import { Icon } from './Shared'
import './Listen.css'

type Props = {
  storyVoices?: string[]
  book: Book
  page: number
  total: number
  pos: Position
  source: HTMLElement | null
  renderError: string
  onPosition: (id: string, patch: Partial<Position>) => void
}

export function Listen({ storyVoices, book, page, total, pos, source, renderError, onPosition }: Props) {
  const [open, setOpen] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [rate, setRate] = useState(1)
  const [voiceId, setVoiceId] = useState(() => {
    try { return localStorage.getItem('leaf:voice') ?? '' } catch { return '' }
  })
  const [timer, setTimer] = useState<{ minutes: number; end: number } | null>(null)
  const [message, setMessage] = useState('')
  const [finished, setFinished] = useState(false)
  const [turn, setTurn] = useState<{ page: number; direction: number } | null>(null)
  const { voices, ready } = useDeviceVoices()
  // Guest excerpts must stay on the reader's device, even if Lamphour is hosted elsewhere.
  const narrators = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) ? storyVoices ?? [] : []
  const device = voices.find(item => item.voiceURI === voiceId)
    ?? voices.find(item => item.default)
    ?? voices.find(item => item.lang === navigator.language) ?? voices[0]
  // Highlights can split text nodes. Rebuild their offsets after React commits the page.
  const [mapping, setMapping] = useState<ReturnType<typeof narrationPage> | null>(null)
  useLayoutEffect(() => {
    setMapping(open && source?.dataset.page === String(page) ? narrationPage(source, book.type === 'PDF') : null)
  }, [open, source, page, book.type, pos.highlights])
  const content = open && source?.dataset.page === String(page) && mapping?.root === source ? mapping : null
  const count = content?.sentences.length ?? 0
  const saved = pos.listening?.page === page ? pos.listening.sentence : 0
  const index = turn?.page === page && turn.direction < 0 ? count - 1 : Math.min(count - 1, saved)
  const sentence = content?.sentences[index]
  const selected = narrators.find(name => voiceId === 'story:' + name)
  const story = selected ?? (voiceId ? undefined : narrators[0])
  const voice = story || device
  const unavailable = !story && !canListen ? 'This browser does not support speech playback.'
    : ready && !voice ? 'No device voices available. Install a system voice to listen.'
    : renderError ? 'Unable to read this page.'
    : content && !count ? 'No readable text on this page. Try the next page.' : ''

  function seek(next: number) {
    setMessage('')
    setFinished(false)
    if (next >= 0 && next < count) {
      onPosition(book.id, { listening: { page, sentence: next } })
      return
    }
    const direction = next < 0 ? -1 : 1
    const target = page + direction
    if (target < 1 || target > total) {
      setPlaying(false)
      setFinished(true)
      setTimer(null)
      return
    }
    setTurn({ page: target, direction })
    onPosition(book.id, { page: target, listening: { page: target, sentence: 0 } })
  }

  useEffect(() => {
    if (!open) return
    if (turn && page !== turn.page) setTurn(null)
    if (turn?.page === page && content && !count && !renderError && playing) {
      const next = page + turn.direction
      if (next >= 1 && next <= total) {
        setTurn({ page: next, direction: turn.direction })
        onPosition(book.id, { page: next, listening: { page: next, sentence: 0 } })
        return
      }
    }
    if (unavailable) setPlaying(false)
    if (content || renderError) setTurn(null)
    if (!unavailable && count && (pos.listening?.page !== page || saved !== index)) {
      onPosition(book.id, { listening: { page, sentence: index } })
    }
  }, [open, page, turn, content, count, playing, renderError, total, unavailable, onPosition,
    book.id, pos.listening?.page, saved, index])

  useEffect(() => {
    setMessage('')
    setFinished(false)
  }, [page])

  useEffect(() => {
    if (!timer) return
    const timeout = window.setTimeout(() => {
      setPlaying(false)
      setTimer(null)
      setMessage('Sleep timer ended')
    }, Math.max(0, timer.end - Date.now()))
    return () => clearTimeout(timeout)
  }, [timer])

  useNarrator({
    id: page + '/' + index, text: story ? '' : sentence?.text ?? '', rate, voice: device,
    playing: open && playing && !unavailable,
    onEnd: () => seek(index + 1),
    onError: error => { setPlaying(false); setMessage(error) },
  })

  const loading = useStoryNarrator({
    id: page + '/' + index, sentence, next: content?.sentences[index + 1], voice: story,
    playing: open && playing && !unavailable, rate, onEnd: () => seek(index + 1),
    onError: () => {
      setPlaying(false)
      setMessage('Could not play this passage. Choose another voice or press play.')
    },
  })

  useEffect(() => {
    if (!content || !sentence || !voice || unavailable) return
    const range = content.rangeFor(sentence)
    if (!range) return
    if (CSS.highlights) CSS.highlights.set('lamphour-spoken', new Highlight(range))
    const rect = range.getBoundingClientRect()
    const bottom = document.querySelector('.listen-player')?.getBoundingClientRect().top ?? innerHeight
    const top = window.innerWidth <= 800 ? 86 : 24
    if (rect.top < top || rect.bottom > bottom - 20) {
      window.scrollBy({ top: rect.top - Math.max(top, (bottom - rect.height) / 2), behavior: 'instant' })
    }
    if (rect.left < 0 || rect.right > innerWidth) {
      range.startContainer.parentElement?.scrollIntoView({ block: 'nearest', inline: 'center' })
    }
    return () => { CSS.highlights?.delete('lamphour-spoken') }
  }, [content, sentence, voice, unavailable])

  function togglePanel() {
    setOpen(!open)
    setPlaying(!open)
    setTimer(null)
    setTurn(null)
    setMessage('')
    setFinished(false)
  }

  function togglePlay() {
    setMessage('')
    if (finished) {
      setFinished(false)
      onPosition(book.id, { page: 1, listening: { page: 1, sentence: 0 } })
    }
    setPlaying(!playing)
  }

  const status = unavailable || message || (!voice ? 'Loading voices…' : !content ? 'Loading page…'
    : loading && playing ? 'Preparing narration…' : finished ? 'Book finished' : 'Page ' + page + ' · Sentence ' + (index + 1) + ' of ' + count)
  const playLabel = finished ? 'Replay book' : playing ? 'Pause' : 'Play'

  return <>
    <button className="btn small listen-launch" aria-expanded={open} onClick={togglePanel}>
      <Icon name="headphones"/>{open ? 'Close player' : 'Listen as audiobook'}
    </button>
    {open && <section className="listen-player" aria-label="Lamphour Listen">
      <div className="listen-row">
        <div className="listen-info">
          <strong><Icon name="headphones"/>Lamphour Listen</strong>
          <span role={unavailable || message ? 'status' : undefined}>{status}</span>
        </div>
        <div className="listen-transport">
          <button title="Previous sentence" aria-label="Previous sentence" disabled={!content || (page === 1 && index <= 0)}
            onClick={() => seek(index - 1)}><Icon name="skipBack"/></button>
          <button className="listen-play" title={playLabel} aria-label={playLabel}
            disabled={!sentence || !voice} onClick={togglePlay}><Icon name={playing && sentence && voice ? 'pause' : 'play'}/></button>
          <button title="Next sentence" aria-label="Next sentence" disabled={!content || (page === total && index >= count - 1)}
            onClick={() => seek(index + 1)}><Icon name="skipNext"/></button>
        </div>
        <button aria-label="Close audio player" title="Close audio player" onClick={togglePanel}><Icon name="close"/></button>
      </div>
      <input type="range" aria-label="Sentence on this page" aria-valuetext={status}
        min={1} max={Math.max(1, count)} value={index + 1 || 1} disabled={count < 2}
        onChange={event => seek(Number(event.target.value) - 1)}/>
      <div className="listen-options">
        <select aria-label="Narrator voice" title="Narrator voice" value={story ? 'story:' + story : device?.voiceURI ?? ''}
          onChange={event => {
            const id = event.target.value
            setVoiceId(id)
            setMessage('')
            try { localStorage.setItem('leaf:voice', id) } catch { /* keep the session choice */ }
          }}>
          {narrators.length > 0 && <optgroup label="English storytellers · Local">
            {narrators.map(name => <option key={name} value={'story:' + name}>{name} · Storyteller</option>)}
          </optgroup>}
          {!voice && <option value="">Device voice</option>}
          <optgroup label="Device voices">
            {voices.map(item => <option key={item.voiceURI} value={item.voiceURI}>{item.name} · {item.lang}</option>)}
          </optgroup>
        </select>
        <select aria-label="Playback speed" title="Playback speed" value={rate} onChange={event => setRate(Number(event.target.value))}>
          {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map(speed => <option key={speed} value={speed}>{speed}×</option>)}
        </select>
        <select aria-label="Sleep timer" title="Sleep timer" value={timer?.minutes ?? 0}
          onChange={event => {
            const minutes = Number(event.target.value)
            setTimer(minutes ? { minutes, end: Date.now() + minutes * 60_000 } : null)
          }}>
          <option value={0}>Sleep timer</option>
          {[5, 10, 15, 30, 45, 60].map(minutes => <option key={minutes} value={minutes}>{minutes} min</option>)}
        </select>
      </div>
    </section>}
  </>
}
