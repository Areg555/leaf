import type { Book, Position, State } from '../types'
import { dayAgo, dayKey, progress, position, currentStreak, readingMinutes, goalPercent } from '../reading'
export function Brand() {
  return <div className="brand"><img src="/lamphour.png" alt="" width="48" height="48"/>Lamphour</div>
}

const paths: Record<string, string> = {
  user: 'M20 21v-1a6 6 0 0 0-6-6h-4a6 6 0 0 0-6 6v1M12 3a4 4 0 1 0 0 8a4 4 0 1 0 0-8',
  lock: 'M7 10V8a5 5 0 0 1 10 0v2M6 10h12q2 0 2 2v8q0 2-2 2H6q-2 0-2-2v-8q0-2 2-2M12 15v2',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12ZM12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6',
  eyeOff: 'M3 3l18 18M10 5.2A11 11 0 0 1 12 5c6.5 0 10 7 10 7s-.9 1.8-2.7 3.6M6 7C3.5 9 2 12 2 12s3.5 7 10 7q3 0 5-1.6M10 10a3 3 0 0 0 4 4',
  headphones: 'M3 15v-3a9 9 0 0 1 18 0v3M3 14q0-2 2-2h2v9H5q-2 0-2-2ZM21 14q0-2-2-2h-2v9h2q2 0 2-2Z',
  play: 'M7 4l13 8-13 8Z',
  pause: 'M6 5h3v14H6ZM15 5h3v14h-3Z',
  skipBack: 'M5 5v14M19 5 8 12l11 7Z',
  skipNext: 'M19 5v14M5 5l11 7-11 7Z',
  notebook: 'M6 3h13a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM3 7h4M3 12h4M3 17h4M11 8h5M11 12h4',
  close: 'M6 6l12 12M6 18 18 6',
  home:'m3 10 9-7 9 7v10H3Z M9 20v-7h6v7', library:'M4 5h4v15H4z M9 5h4v15H9z M15 6l4-1 3 14-4 1Z', streaks:'M13 2c1 5-2 6-2 9 2-1 3-3 3-4 4 3 6 6 5 10a7 7 0 0 1-14-1c0-4 3-6 4-8 0 2 1 3 3 4', settings:'m10 3 4 0 1 3 3 1 3-1 2 4-2 2v3l2 2-2 4-3-1-3 1-1 3H10l-1-3-3-1-3 1-2-4 2-2v-3L1 9l2-4 3 1 3-1Z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z', plus:'M12 5v14M5 12h14', arrow:'M5 12h14m-6-6 6 6-6 6', back:'M19 12H5m6-6-6 6 6 6', book:'M12 5v15M12 5C8 3 5 3 2 4v15c4-1 7-1 10 1 3-2 6-1 10-1V4c-3-1-6-1-10 1Z', bookmark:'M6 3h12v18l-6-4-6 4Z', check:'m5 12 4 4L19 6', trophy:'M7 3h10v7a5 5 0 0 1-10 0V3ZM7 5H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4M12 15v5m-4 1h8', list:'M8 5h12M8 12h12M8 19h12M3 5h1M3 12h1M3 19h1', trash:'M4 7h16 M10 3h4 M6 7l1 14h10l1-14 M10 11v6 M14 11v6', clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z M12 7v5l3 2'
}
export function Icon({name}: {name: string}) {return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name] || paths.book}/></svg>}
export function Cover({book}: {book: Book}) {
  const artwork = book.style === 'night' ? <>
    <circle cx="50" cy="27" r="15"/>
    <path d="M12 58 39 32l18 18 14-17 20 25M16 15h1M78 10h1M65 18h1"/>
  </> : book.style === 'dusk' ? <>
    <path d="M4 56 35 18 57 44 74 25 96 56M20 56h60"/>
    <circle cx="70" cy="12" r="7"/>
  </> : book.style === 'clay' ? <>
    <path d="M23 25h45v9a21 21 0 0 1-21 21h-3a21 21 0 0 1-21-21ZM68 29h5a8 8 0 0 1 0 16h-8M14 56h71M39 19c6-6-6-9 0-15m14 15c6-6-6-9 0-15"/>
  </> : <>
    <path d="M50 2v7m-19 18a19 18 0 0 1 38 0ZM37 31l-8 12m34-12 8 12M49 31v10"/>
    <path d="M50 54Q39 44 22 48l-5 9q20-4 33 4 13-8 33-4l-5-9q-17-4-28 6v7"/>
  </>
  return <div className={`cover ${book.style}`} aria-hidden="true"><span className="covername">{book.title}</span><svg className="art" viewBox="0 0 100 65" fill="none" stroke="currentColor" strokeWidth="1.6">{artwork}</svg><span className="coverauthor">{book.sample ? 'Lamphour editions' : `${book.type} document`}</span></div>
}
export function Progress({value}: {value: number}) {return <div className="progress" role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}><i style={{width:`${Math.min(100, Math.max(0, value))}%`}}/></div>}
export function BookCard({book, pos, open}: {book: Book; pos: Position; open: (id: string)=>void}) {
  const pct = progress(book,pos)
  return <button className="book-card" onClick={()=>open(book.id)}><div className="cover-wrap"><Cover book={book}/></div><span className="book-title">{book.title}</span><span className="book-author">{book.author}</span><Progress value={pct}/><div className="cardfoot"><span>{pct}% read</span><span className="tag">{book.type}</span></div></button>
}
export function Shelf({books,state,open}: {books: Book[]; state: State; open: (id:string)=>void}) {return <div className="shelf">{books.map(b=><BookCard key={b.id} book={b} pos={position(state,b)} open={open}/>)}</div>}
export function Week({state}: {state: State}) {return <div className="week">{Array.from({length:7},(_,j)=>{const i=6-j,d=dayAgo(i),k=dayKey(d),done=state.days[k]?.done;return <div className="day" key={k}><span>{d.toLocaleDateString('en',{weekday:'short'}).slice(0,2)}</span><i className={done?'done':i===0?'today':''} title={k}>{done?'✓':d.getDate()}</i></div>})}</div>}
export function Goal({state}: {state: State}) {return <div><div className="goal-line"><span>Today's goal</span><span>{readingMinutes(state)} / {state.settings.goal} min</span></div><Progress value={goalPercent(state)}/></div>}
export function StreakPanel({state,onOpen}: {state: State; onOpen:()=>void}) {const n=currentStreak(state.days); return <div className="panel streak"><div className="section-title" style={{margin:0}}><h2>Reading streak</h2><span className="tiny">LAST 7 DAYS</span></div><div className="streak-head"><div className="flame"><Icon name="streaks"/></div><div><strong>{n} {n===1?'day':'days'}</strong><span>{n?'Keep your momentum going!':'Every habit starts with day one.'}</span></div></div><Week state={state}/><Goal state={state}/><button className="textlink" onClick={onOpen}>View my activity →</button></div>}
