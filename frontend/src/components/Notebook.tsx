import { useEffect, useMemo, useRef, useState } from 'react'
import type { Book, NotebookEntry, State } from '../types'
import { Icon } from './Shared'
import './Notebook.css'

type Entry = { book: Book; id: string; note: NotebookEntry }
type Props = {
  books: Book[]
  positions: State['positions']
  current?: Book
  signedIn: boolean
  warning?: string
  onChange: (book: Book, id: string, note: NotebookEntry | null) => void
  onJump: (book: Book, page: number) => void
  onClose: () => void
}

export function Notebook({ books, positions, current, signedIn, warning, onChange, onJump, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [filter, setFilter] = useState(current?.id ?? '')
  const [editing, setEditing] = useState<Entry | null>(null)
  const [draft, setDraft] = useState('')
  const book = books.find(item => item.id === filter)
  const entries = useMemo(() => (book ? [book] : books).flatMap(book =>
    Object.entries(positions[book.id]?.notes ?? {}).map(([id, note]) => ({ book, id, note }))
  ).sort((a, b) => b.note.created - a.note.created), [books, book, positions])

  useEffect(() => {
    const panel = dialog.current!
    panel.showModal()
    return () => panel.close()
  }, [])

  function startEdit(entry: Entry) {
    setEditing(entry)
    setDraft(entry.note.text)
  }

  function dismiss() {
    if (editing && draft !== editing.note.text && !window.confirm('Discard your unsaved changes?')) return
    if (editing) setEditing(null)
    else onClose()
  }

  return <dialog ref={dialog} className="notebook" aria-labelledby="notebook-title"
    onCancel={event => { event.preventDefault(); dismiss() }}
    onClick={event => { if (event.target === dialog.current) dismiss() }}>
    <div className="notebook-body">
      <header>
        <Icon name="notebook"/>
        <h2 id="notebook-title">Lamphour Notebook</h2>
        <button className="note-icon" aria-label={editing ? 'Cancel editing' : 'Close notebook'} onClick={dismiss}><Icon name="close"/></button>
      </header>
      {warning && <div className="note-warning" role="alert">{warning}</div>}
      {editing ? <form className="note-form" onSubmit={event => {
        event.preventDefault()
        if (!draft.trim() && !editing.note.quote) return
        onChange(editing.book, editing.id, { ...editing.note, text: draft.trim() })
        setEditing(null)
      }}>
        <div className="note-source">{editing.book.title} · Page {editing.note.page}</div>
        {editing.note.quote && <blockquote>{editing.note.quote}</blockquote>}
        <label htmlFor="note-body">{editing.note.text ? 'Edit note' : 'Your thoughts'}</label>
        <textarea id="note-body" autoFocus rows={6} maxLength={4000} placeholder="Write a note…"
          value={draft} onChange={event => setDraft(event.target.value)}/>
        <div className="note-actions">
          <small>{draft.length} / 4000</small>
          <button type="button" className="btn small secondary" onClick={dismiss}>Cancel</button>
          <button className="btn small" disabled={!draft.trim() && !editing.note.quote}>Save note</button>
        </div>
      </form> : <>
        <div className="note-filters">
          <select aria-label="Filter by book" value={filter} onChange={event => setFilter(event.target.value)}>
            <option value="">All books</option>
            {books.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
          {book && <button className="btn small" onClick={() => startEdit({
            book, id: crypto.randomUUID(),
            note: { page: positions[book.id]?.page ?? 1, text: '', quote: '', created: Date.now() },
          })}><Icon name="plus"/>New note</button>}
        </div>
        <div className="note-list" key={filter}>
          {!entries.length && <div className="note-empty">
            <img src="/lamphour.png" alt="" width="56" height="56"/>
            <h3>{book ? 'No notes in this book yet' : 'Your notebook is empty'}</h3>
            <p>{book ? 'Write a note or select a passage while reading and choose “Save to notebook”.'
              : 'Choose a book above to write a note, or save a passage while reading.'}</p>
          </div>}
          {entries.map(entry => <article key={entry.book.id + entry.id}>
            <div className="note-actions">
              <button className="note-jump" title="Open this page" onClick={() => onJump(entry.book, entry.note.page)}>
                <span>{entry.book.title}</span> · Page {entry.note.page}<Icon name="arrow"/>
              </button>
              <button className="note-icon" aria-label="Delete entry" title="Delete entry" onClick={() => {
                if (window.confirm('Delete this notebook entry?')) onChange(entry.book, entry.id, null)
              }}><Icon name="trash"/></button>
            </div>
            {entry.note.quote && <blockquote>{entry.note.quote}</blockquote>}
            {entry.note.text && <p>{entry.note.text}</p>}
            <button className="textlink" onClick={() => startEdit(entry)}>
              {entry.note.text ? 'Edit note' : 'Add a thought'}
            </button>
          </article>)}
        </div>
        <footer>{entries.length} {entries.length === 1 ? 'entry' : 'entries'} · {signedIn ? 'Account notebook' : 'Stored in this browser'}</footer>
      </>}
    </div>
  </dialog>
}
