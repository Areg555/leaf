export type Sentence = { start: number; end: number; text: string; paragraph?: boolean }

export function sentences(text: string) {
  const parts: Sentence[] = []
  function append(start: number, value: string) {
    const trimmed = value.trim()
    if (!/[\p{L}\p{N}]/u.test(trimmed)) return
    start += value.length - value.trimStart().length
    const end = start + trimmed.length
    parts.push({ start, end, text: trimmed, paragraph: /^\s*\n/.test(text.slice(end, end + 20)) })
  }
  if (typeof Intl.Segmenter === 'function') {
    const splitter = new Intl.Segmenter(undefined, { granularity: 'sentence' })
    for (const { index, segment } of splitter.segment(text)) append(index, segment)
  } else {
    for (const match of text.matchAll(/[^.!?。！？\r\n]+[.!?。！？]*/gu)) append(match.index!, match[0])
  }
  return parts
}

// Keep utterances short for devices whose speech engines time out on long text.
export function speechChunks(text: string) {
  const chunks: string[] = []
  while (text.length > 160) {
    let end = text.lastIndexOf(' ', 160)
    if (end < 80) end = 160
    if (/[\uD800-\uDBFF]/.test(text[end - 1])) end--
    chunks.push(text.slice(0, end))
    text = text.slice(end).trimStart()
  }
  if (text) chunks.push(text)
  return chunks
}

// Map spoken offsets back to the rendered text without modifying PDF.js or saved marks.
export function narrationPage(root: HTMLElement, pdf: boolean) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const nodes: { node: Node; start: number; end: number }[] = []
  let text = ''
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const value = node.textContent
    if (!value) continue
    if (pdf && text && !/\s$/.test(text) && !/^[\s.,:;!?。！？]/.test(value)) text += ' '
    nodes.push({ node, start: text.length, end: text.length + value.length })
    text += value
  }
  function rangeFor(sentence: Sentence) {
    const first = nodes.find(item => item.end > sentence.start)
    const last = nodes.find(item => item.end >= sentence.end)
    if (!first || !last) return
    const range = document.createRange()
    range.setStart(first.node, sentence.start - first.start)
    range.setEnd(last.node, sentence.end - last.start)
    return range
  }
  return { root, sentences: sentences(text), rangeFor }
}
