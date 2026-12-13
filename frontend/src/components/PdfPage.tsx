import { useEffect, useRef, useState } from 'react'
import { SelectionActions } from './SelectionActions'
import type { PDFDocumentProxy, RenderTask, TextLayer } from 'pdfjs-dist'
import type { Highlight, HighlightRect, Mode, PdfHighlight } from '../types'

const PAGE_UNITS = 10_000
const MAX_RECTS = 256

type PageProps = {
  onSource: (element: HTMLElement | null) => void
  doc: PDFDocumentProxy
  page: number
  zoom: number
  mode: Mode
  highlights: Record<string, Highlight>
  onQuote: (quote: string, page: number) => void
  onHighlight: (highlight: PdfHighlight) => void
  onError: (message: string) => void
  notify: (message: string) => void
}

export function PdfPage({ mode, ...props }: PageProps) {
  const scroll = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const element = scroll.current!
    const measure = () => {
      const style = getComputedStyle(element)
      setWidth(Math.max(150, element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)))
    }
    const observer = new ResizeObserver(measure)
    measure()
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return <div className={`pdf-scroll ${mode}`} ref={scroll}>
    {width > 0 && <PageContent key={`${props.page}:${props.zoom}:${width}`} width={width} {...props}/>}
  </div>
}

function selectionRects(range: Range, bounds: DOMRect) {
  const rects: HighlightRect[] = []
  const ancestor = range.commonAncestorContainer
  const walker = document.createTreeWalker(ancestor, NodeFilter.SHOW_TEXT)
  const segment = document.createRange()
  const coordinate = (value: number) => Math.round(Math.max(0, Math.min(1, value)) * PAGE_UNITS)
  let node = ancestor.nodeType === Node.TEXT_NODE ? ancestor : walker.nextNode()
  while (node) {
    if (range.intersectsNode(node)) {
      segment.selectNodeContents(node)
      if (node === range.startContainer) segment.setStart(node, range.startOffset)
      if (node === range.endContainer) segment.setEnd(node, range.endOffset)
      for (const rect of segment.getClientRects()) {
        const left = coordinate((rect.left - bounds.left) / bounds.width)
        const top = coordinate((rect.top - bounds.top) / bounds.height)
        const right = coordinate((rect.right - bounds.left) / bounds.width)
        const bottom = coordinate((rect.bottom - bounds.top) / bounds.height)
        if (right > left && bottom > top) rects.push([left, top, right, bottom])
        if (rects.length > MAX_RECTS) return rects
      }
    }
    node = walker.nextNode()
  }
  return rects
}

function PageContent({
  onSource, doc, page, zoom, width, highlights, onHighlight, onQuote, onError, notify,
}: Omit<PageProps, 'mode'> & { width: number }) {
  const frame = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const textRef = useRef<HTMLDivElement>(null)
  const [rendering, setRendering] = useState(true)
  const [hasText, setHasText] = useState<boolean | null>(null)

  useEffect(() => {
    if (hasText === null) return
    onSource(textRef.current)
    return () => onSource(null)
  }, [onSource, hasText])

  useEffect(() => {
    const canvas = canvasRef.current!
    const text = textRef.current!
    let active = true
    let task: RenderTask | undefined
    let layer: TextLayer | undefined
    onError('')
    async function render() {
      try {
        const pdfPage = await doc.getPage(page)
        if (!active) return
        const natural = pdfPage.getViewport({ scale: 1 })
        const scale = Math.min(width / natural.width, 1.5) * zoom
        const cssViewport = pdfPage.getViewport({ scale })
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(16_000_000 / (cssViewport.width * cssViewport.height)))
        const viewport = pdfPage.getViewport({ scale: scale * pixelRatio })
        canvas.width = Math.ceil(viewport.width)
        canvas.height = Math.ceil(viewport.height)
        canvas.style.width = `${cssViewport.width}px`
        canvas.style.height = `${cssViewport.height}px`
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('Canvas unavailable')
        task = pdfPage.render({ canvasContext: ctx, viewport })
        await task.promise
        if (!active) return
        setRendering(false)
        try {
          const { TextLayer } = await import('pdfjs-dist')
          if (!active) return
          text.style.setProperty('--scale-factor', String(scale * pdfPage.userUnit))
          layer = new TextLayer({ container: text, viewport: cssViewport, textContentSource: pdfPage.streamTextContent() })
          await layer.render()
          if (active) setHasText(layer.textContentItemsStr.some(value => value.trim()))
        } catch {
          if (active) {
            text.replaceChildren()
            setHasText(false)
          }
        }
      } catch (error) {
        if (active) {
          setRendering(false)
          onError(error instanceof Error ? error.message : 'Unable to render this PDF page.')
        }
      }
    }
    void render()
    return () => {
      active = false
      task?.cancel()
      layer?.cancel()
      text.replaceChildren()
    }
  }, [doc, page, zoom, width, onError])

  function saveHighlight(range: Range) {
    if (!frame.current) return false
    const text = Array.from(range.toString().replace(/\s+/g, ' ').trim()).slice(0, 300).join('')
    const rects = selectionRects(range, frame.current.getBoundingClientRect())
    if (!text || !rects.length) return false
    if (rects.length > MAX_RECTS) {
      notify('Select a shorter passage to highlight.')
      return false
    }
    onHighlight({ page, text, rects })
    return true
  }

  return <>
    <SelectionActions format="PDF" source={textRef} page={page} hasText={hasText} onQuote={onQuote}
      onHighlight={saveHighlight} notify={notify}/>
    <div className="pdf-page-frame" ref={frame}>
      <canvas ref={canvasRef} aria-label={`PDF page ${page}`} role="img"/>
      <div className="pdf-highlight-layer" aria-hidden="true">
        {!rendering && Object.entries(highlights).map(([id, entry]) => (
          entry.page === page && 'rects' in entry && entry.rects.map(([left, top, right, bottom], index) => (
            <span key={`${id}:${index}`} className="pdf-highlight" style={{
              left: `${left / 100}%`, top: `${top / 100}%`,
              width: `${(right - left) / 100}%`, height: `${(bottom - top) / 100}%`,
            }}/>
          ))
        ))}
      </div>
      <div data-page={page} ref={textRef} className="pdf-text-layer"/>
    </div>
    {rendering && <div className="reader-loading" role="status">Rendering page…</div>}
  </>
}
