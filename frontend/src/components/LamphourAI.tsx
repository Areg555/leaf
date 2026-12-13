import { useEffect, useRef, useState } from 'react'
import { ApiError, askLamphour, type Account, type ChatMessage } from '../api'
import type { Policy } from '../types'
import { Icon } from './Shared'
import './LamphourAI.css'

type Passage = { text: string; selected: boolean; clipped: boolean }

// Only read rendered book text. Never include controls, the rest of the document or other pages.
function readPassage(): Passage {
  const page = document.querySelector('.reader-page, .pdf-text-layer')
  const selection = window.getSelection()
  const selected = !!(page && selection && !selection.isCollapsed &&
    page.contains(selection.anchorNode) && page.contains(selection.focusNode) && selection.toString().trim())
  const text = (selected ? selection!.toString() :
    page?.matches('.pdf-text-layer') ? Array.from(page.querySelectorAll('span'), span =>
      span.childElementCount ? '' : span.textContent).join(' ') : page?.textContent ?? '').trim()
  return { text: text.slice(0, 6000), selected, clipped: text.length > 6000 }
}

function Sparkles() {
  return <svg viewBox="0 0 32 32" aria-hidden="true" fill="currentColor">
    <path d="M13.2 5.5C15 14.1 16.7 16 24.5 17.7c-7.8 1.8-9.5 3.7-11.3 12.2C11.4 21.4 9.7 19.5 2 17.7 9.7 16 11.4 14.1 13.2 5.5Z"/>
    <path d="M24 1c.9 4.6 2.1 5.8 6.5 6.8-4.4 1-5.6 2.2-6.5 6.8-.9-4.6-2.1-5.8-6.5-6.8C21.9 6.8 23.1 5.6 24 1Z"/>
  </svg>
}

export function LamphourAI({ account, page, policy }: { account: Account | null; page?: number; policy: Policy }) {
  const [open, setOpen] = useState(false)
  const [passage, setPassage] = useState<Passage>()
  const [history, setHistory] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState('')
  const [error, setError] = useState('')
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const request = useRef<AbortController | null>(null)
  const attached = !!passage?.text
  const setup = policy.aiConfigured === false ? 'Lamphour AI is not configured on this server.'
    : !account && policy.aiGuests === false ? 'Sign in to use Lamphour AI.' : ''
  const prompts = attached
    ? passage?.selected ? ['Explain this passage', 'Give me an example'] : ['Summarize this page', 'Quiz me']
    : ['Recommend a book', 'Plan a reading habit']

  function close() {
    setOpen(false)
    button.current?.focus({preventScroll: true})
  }

  function reset() {
    request.current?.abort()
    request.current = null
    setPending('')
    setDraft('')
    setHistory([])
    setError('')
    input.current?.focus()
  }

  function toggle() {
    if (open) return close()
    if (page) {
      const next = readPassage()
      if (next.selected && next.text !== passage?.text) reset()
      if (next.selected || !passage?.selected) setPassage(next)
      window.getSelection()?.removeAllRanges()
    }
    setOpen(true)
  }

  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => {
    if (!open) return
    input.current?.focus({preventScroll: true})
    function dismiss(event: KeyboardEvent) {
      if (event.key === 'Escape') close()
    }
    function outside(event: PointerEvent) {
      if (!panel.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('keydown', dismiss)
    document.addEventListener('pointerdown', outside)
    return () => {
      document.removeEventListener('keydown', dismiss)
      document.removeEventListener('pointerdown', outside)
    }
  }, [open])

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [open, pending, history, error])

  async function send() {
    const question = draft.trim()
    if (!question || request.current || setup) return
    const controller = new AbortController()
    request.current = controller
    setPending(question)
    setDraft('')
    setError('')
    try {
      const answer = await askLamphour(account, question, passage?.text ?? '', history, controller.signal)
      if (!controller.signal.aborted) setHistory([...history,
        { role: 'user', content: question }, { role: 'assistant', content: answer }])
    } catch (err) {
      if (controller.signal.aborted) return
      setDraft(question)
      if (err instanceof ApiError && err.status === 401 && !account) {
        setError('Sign in to Lamphour to use the AI assistant.')
      } else if (err instanceof ApiError && err.status === 404) {
        setError('Lamphour AI is unavailable on this server.')
      } else {
        setError(err instanceof ApiError ? err.message : 'Could not reach Lamphour AI. Please try again.')
      }
    } finally {
      if (request.current === controller) {
        request.current = null
        setPending('')
        if (panel.current?.contains(document.activeElement)) input.current?.focus()
      }
    }
  }

  return <div className="lamphour-ai" ref={panel}>
    {open && <>
      <div className="ai-aura" aria-hidden="true"/>
      <section className="ai-panel" id="lamphour-assistant" role="dialog" aria-label="Lamphour AI">
        <div className="ai-heading">
          <Sparkles/> Lamphour AI
          {page && <small><Icon name="book"/> {passage?.selected ? 'Selection' : 'Page ' + page}
            {passage?.clipped && ' · excerpt'}</small>}
          {(history.length > 0 || error) && <button type="button" onClick={reset}>Clear chat</button>}
        </div>
        {passage?.selected && <div className="ai-quote">
          <span>“{passage.text}”</span>
          <button type="button" aria-label="Use page instead" title="Use page instead"
            onClick={() => { reset(); setPassage(readPassage()) }}>×</button>
        </div>}
        {!history.length && !pending && !error && <>
          <h2>{attached ? 'What would you like to know?' : 'How can I help you read?'}</h2>
          <div className="ai-suggestions">{prompts.map(prompt =>
            <button type="button" key={prompt} onClick={() => {
              setDraft(prompt)
              input.current?.focus()
            }}>{prompt}</button>)}</div>
        </>}
        <div className="ai-log" role="log" ref={log} aria-live="polite">
          {history.map(({role, content}, i) => <p className={'ai-' + role} key={i}>{content}</p>)}
          {pending && <><p className="ai-user">{pending}</p><p role="status">Thinking…</p></>}
          {error && <p role="alert">{error}</p>}
        </div>
        <form className="ai-input" onSubmit={event => { event.preventDefault(); void send() }}>
          <input ref={input} aria-label="Ask Lamphour AI" placeholder={pending ? 'Waiting for Lamphour…' : 'Ask Lamphour AI…'}
            maxLength={1000} value={draft} readOnly={!!pending} autoComplete="off"
            onChange={event => setDraft(event.target.value)}/>
          {pending ? <button key="stop" type="button" aria-label="Stop response" onClick={() => {
            request.current?.abort()
            request.current = null
            setDraft(pending)
            setPending('')
            input.current?.focus()
          }}><span className="ai-stop"/></button>
          : <button key="send" type="submit" aria-label="Send question" disabled={!draft.trim() || !!setup}><Icon name="arrow"/></button>}
        </form>
        {setup ? <div className="ai-note" role="status">{setup}</div> :
        <div className="ai-note">{page && !attached && 'No readable text on this page. '}
          {attached ? 'Sends this ' + (passage?.selected ? 'selection' : passage?.clipped ? 'excerpt' : 'page') + ' and recent chat' : 'Sends recent chat'} to OpenAI.
        </div>}
      </section>
    </>}
    <button type="button" ref={button} className="ai-orb" aria-expanded={open}
      aria-controls={open ? 'lamphour-assistant' : undefined} aria-haspopup="dialog"
      aria-label={open ? 'Close Lamphour AI' : 'Open Lamphour AI'} title={open ? 'Close Lamphour AI' : 'Ask Lamphour AI'}
      onPointerDown={event => { if (event.pointerType === 'mouse') event.preventDefault() }} onClick={toggle}>
      {open ? <Icon name="plus"/> : <Sparkles/>}
    </button>
  </div>
}
