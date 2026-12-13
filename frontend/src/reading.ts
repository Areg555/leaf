import type { Book, Highlight, Position, Day, State } from './types'
import { DEFAULT_STATE } from './types'
const STATE_KEY = 'leaf:react-state:v1'
export function loadState(): State {
  try {
    const raw = JSON.parse(localStorage.getItem(STATE_KEY) || 'null')
    return raw ? { ...DEFAULT_STATE, ...raw, settings: { ...DEFAULT_STATE.settings, ...raw.settings }, days: raw.days || {}, positions: raw.positions || {} } : DEFAULT_STATE
  } catch { return DEFAULT_STATE }
}
export function saveState(state: State) { localStorage.setItem(STATE_KEY, JSON.stringify(state)) }
export function dayKey(d = new Date()): string {
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
}
export function dayAgo(n: number) { const d = new Date(); d.setDate(d.getDate() - n); return d }
export function currentStreak(days: Record<string, Day>) {
  let n = 0, i = days[dayKey()]?.done ? 0 : 1
  while (days[dayKey(dayAgo(i))]?.done) { n++; i++ }
  return n
}
export function longestStreak(days: Record<string, Day>) {
  let max = 0, count = 0, prev: string | undefined
  for (const key of Object.keys(days).filter(k => days[k].done).sort()) {
    const date = new Date(key + 'T12:00:00'); date.setDate(date.getDate() - 1)
    count = dayKey(date) === prev ? count + 1 : 1
    max = Math.max(max, count); prev = key
  }
  return max
}
export function addSeconds(state: State, seconds: number, date = new Date()): State {
  const k = dayKey(date), old = state.days[k] || { seconds: 0, done: false }
  const total = old.seconds + seconds
  return { ...state, days: { ...state.days, [k]: { seconds: total, done: old.done || total >= state.settings.goal * 60 } } }
}
export function readingMinutes(state: State) { return Math.floor((state.days[dayKey()]?.seconds || 0) / 60) }
export function goalPercent(state: State) { return Math.min(100, (state.days[dayKey()]?.seconds || 0) / (state.settings.goal * 60) * 100) }
export function position(state: State, book: Book): Position { return state.positions[book.id] || { page: 1, marks: [], total: book.total } }
export function progress(book: Book, pos: Position) {
  const total = pos.total || book.total
  return total > 1 ? Math.max(0, Math.min(100, Math.round((pos.page - 1) / (total - 1) * 100))) : 0
}
// Fixed text sections preserve bookmarks when font size changes. Break at word boundaries when possible.
export function textPages(text: string): string[] {
  const pages: string[] = []
  for (let start = 0; start < text.length;) {
    let end = Math.min(start + 1600, text.length)
    if (end < text.length) {
      const near = text.lastIndexOf(' ', end)
      const newline = text.lastIndexOf('\n', end)
      const cut = Math.max(near, newline)
      if (cut > start + 800) end = cut + 1
    }
    pages.push(text.slice(start, end)); start = end
  }
  return pages.length ? pages : ['']
}

// Combine overlapping marks for display only. Each saved entry remains removable.
export function markedRanges(text: string, page: number, highlights: Highlight[]) {
  const ranges: { start: number; end: number }[] = []
  for (const item of highlights) {
    if (item.page !== page || !('start' in item) || item.start < 0 || !item.text
        || !text.startsWith(item.text, item.start)) continue
    ranges.push({ start: item.start, end: item.start + item.text.length })
  }
  ranges.sort((a, b) => a.start - b.start)
  const merged: typeof ranges = []
  for (const range of ranges) {
    const previous = merged.at(-1)
    if (previous && range.start <= previous.end) previous.end = Math.max(previous.end, range.end)
    else merged.push(range)
  }
  return merged
}
