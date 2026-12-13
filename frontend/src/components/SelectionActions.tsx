import { useEffect, useRef, useState, type RefObject } from 'react'
import type { Format } from '../types'
import { Icon } from './Shared'

type Props = {
  format: Format
  source: RefObject<HTMLElement | null>
  page: number
  hasText?: boolean | null
  onHighlight: (range: Range) => boolean
  onQuote: (quote: string, page: number) => void
  notify: (message: string) => void
}

type SelectionInfo = { range: Range; text: string; anchor: { x: number; y: number } | null }

export function SelectionActions({ format, source, page, hasText = true, onHighlight, onQuote, notify }: Props) {
  const [selection, setSelection] = useState<SelectionInfo | null>(null)
  const isPdf = format === 'PDF'
  const actions = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!hasText) return
    function updateSelection() {
      const current = window.getSelection()
      const element = source.current
      if (!current?.rangeCount || current.isCollapsed || !element?.contains(current.anchorNode)
          || !element.contains(current.focusNode) || !current.toString().trim()) {
        if (!actions.current?.contains(document.activeElement)) setSelection(null)
        return
      }
      const range = current.getRangeAt(0)
      const rect = range.getBoundingClientRect()
      const inset = 148
      const x = Math.max(inset, Math.min(window.innerWidth - inset, (rect.left + rect.right) / 2))
      const y = rect.bottom + 58 <= window.innerHeight ? rect.bottom + 8 : Math.max(4, rect.top - 54)
      const visible = rect.bottom > 0 && rect.top < window.innerHeight && rect.right > 0 && rect.left < window.innerWidth
      const text = current.toString().trim()
      setSelection({ range: range.cloneRange(), text: isPdf ? text.replace(/\s+/g, ' ') : text,
        anchor: visible ? { x, y } : null })
    }
    document.addEventListener('selectionchange', updateSelection)
    window.addEventListener('scroll', updateSelection, true)
    window.addEventListener('resize', updateSelection)
    return () => {
      document.removeEventListener('selectionchange', updateSelection)
      window.removeEventListener('scroll', updateSelection, true)
      window.removeEventListener('resize', updateSelection)
    }
  }, [source, hasText, isPdf])

  function clear() {
    window.getSelection()?.removeAllRanges()
    setSelection(null)
  }

  function saveQuote() {
    if (!selection) return
    if (selection.text.length > 6000) {
      notify('Select up to 6,000 characters to save a quote.')
      return
    }
    onQuote(selection.text, page)
    clear()
  }

  function highlight() {
    if (selection && onHighlight(selection.range)) clear()
  }

  return <div ref={actions} onPointerDown={event => {
    if ((event.target as Element).closest('button')) event.preventDefault()
  }}>
    <div className="highlight-toolbar">
      <button type="button" className="btn small" disabled={!selection} onClick={highlight}>Highlight text</button>
      <span>{hasText === false ? 'This page has no selectable text.' : 'Select text to highlight it or save it to your notebook.'}</span>
    </div>
    {selection?.anchor && <div className="selection-actions" role="group" aria-label="Selected text"
      style={{ left: selection.anchor.x, top: selection.anchor.y }}>
      <button type="button" className="btn small" onClick={highlight}>Highlight</button>
      <button type="button" className="btn small" onClick={saveQuote}><Icon name="notebook"/>Save to notebook</button>
    </div>}
  </div>
}
