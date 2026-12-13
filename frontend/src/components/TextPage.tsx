import { useLayoutEffect, useRef, type ReactNode } from 'react'
import type { Highlight, Settings, TextHighlight } from '../types'
import { markedRanges } from '../reading'
import { SelectionActions } from './SelectionActions'

type Props = {
  onSource: (element: HTMLElement | null) => void
  text: string
  page: number
  settings: Settings
  highlights: Record<string, Highlight>
  onHighlight: (highlight: TextHighlight) => void
  onQuote: (quote: string, page: number) => void
  notify: (message: string) => void
}

export function TextPage({ onSource, text, page, settings, highlights, onHighlight, onQuote, notify }: Props) {
  const source = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    onSource(source.current)
    return () => onSource(null)
  }, [onSource])
  const entries = Object.values(highlights)

  function saveHighlight(range: Range) {
    const article = source.current
    if (!article || !article.contains(range.commonAncestorContainer)) return false
    // A selection can start inside a mark or span several existing marks.
    const prefix = document.createRange()
    prefix.selectNodeContents(article)
    prefix.setEnd(range.startContainer, range.startOffset)
    const raw = range.toString()
    const selected = raw.trim()
    const start = prefix.toString().length + raw.length - raw.trimStart().length
    if (!selected || !text.startsWith(selected, start)) return false
    if (entries.some(item => 'start' in item && item.page === page && item.start === start && item.text === selected)) {
      notify('Already highlighted')
      return true
    }
    onHighlight({ page, text: selected, start })
    return true
  }

  const content: ReactNode[] = []
  let offset = 0
  for (const { start, end } of markedRanges(text, page, entries)) {
    content.push(text.slice(offset, start), <mark key={start}>{text.slice(start, end)}</mark>)
    offset = end
  }
  content.push(text.slice(offset))

  return <>
    <div className="txt-actions">
      <SelectionActions format="TXT" source={source} page={page} hasText={!!text.trim()}
        onQuote={onQuote} onHighlight={saveHighlight} notify={notify}/>
    </div>
    <article data-page={page} ref={source} className="reader-page" style={{ fontSize: settings.font, lineHeight: settings.spacing }}>
      {content}
    </article>
  </>
}
