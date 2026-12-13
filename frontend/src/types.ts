export type Format = 'PDF' | 'TXT'
export type Mode = 'light' | 'dark' | 'sepia'
export type Screen = 'home' | 'library' | 'streaks' | 'settings' | 'reader'
export type Book = { id: string; title: string; author: string; type: Format; style: string; total: number; sample?: boolean }
// Left, top, right, and bottom in ten-thousandths of the displayed PDF page.
export type HighlightRect = [number, number, number, number]
export type PdfHighlight = { page: number; text: string; rects: HighlightRect[] }
// UTF-16 offset from the beginning of a fixed TXT page, independent of its layout.
export type TextHighlight = { page: number; text: string; start: number }
export type Highlight = PdfHighlight | TextHighlight
export type NotebookEntry = { page: number; quote: string; text: string; created: number }
export type Position = { page: number; marks: number[]; total?: number; listening?: { page: number; sentence: number }; highlights?: Record<string, Highlight>; notes?: Record<string, NotebookEntry> }
export type Day = { seconds: number; done: boolean }
export type Settings = { goal: number; mode: Mode; font: number; spacing: number; zoom: number }
export type State = { settings: Settings; days: Record<string, Day>; positions: Record<string, Position>; last: string | null }
export type Policy = { maxUploadBytes: number; goalMinutes: number; milestones: number[]; allowedFormats: Format[]; storyVoices?: string[]; aiConfigured?: boolean; aiGuests?: boolean }
export const DEFAULT_POLICY: Policy = { maxUploadBytes: 100 * 1024 * 1024, goalMinutes: 10, milestones: [7, 30, 100], allowedFormats: ['PDF', 'TXT'] }
export const DEFAULT_STATE: State = { settings: { goal: 10, mode: 'light', font: 20, spacing: 1.8, zoom: 1 }, days: {}, positions: {}, last: 's1' }
