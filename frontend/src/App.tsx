import { useCallback, useEffect, useRef, useState } from 'react'
import type { Book, Format, Policy, Position, Screen, Settings, State } from './types'
import { DEFAULT_POLICY } from './types'
import { SAMPLE_BOOKS } from './samples'
import { addSeconds, dayKey, loadState, position, saveState, textPages } from './reading'
import { deleteBook, listBooks, readContent, saveBook } from './storage'
import { ApiError, deleteAccountBook, fetchPolicy, getLibrary, getSession, readAccountBook, signOut, uploadAccountBook, validateImport } from './api'
import type { Account } from './api'
import { useAccountProgress } from './accountProgress'
import { AccountScreen } from './components/AccountScreen'
import { Icon } from './components/Shared'
import { Home, Library, SettingsScreen, Streaks } from './components/Screens'
import { Reader } from './components/Reader'

const NAV: [Exclude<Screen,'reader'>,string][] = [['home','Home'],['library','My library'],['streaks','Reading streaks'],['settings','Settings']]
const STYLES=['botanical','dusk','night','clay','slate']

type LibraryData = { books: Book[]; state: State }

export default function App() {
  const [account, setAccount] = useState<Account | null | undefined>(undefined)
  const [guest, setGuest] = useState(false)
  const [notice, setNotice] = useState('')
  const channel = useRef<BroadcastChannel | null>(null)
  useEffect(() => {
    let active = true
    getSession().then(user => {
      if (active) setAccount(user)
    }).catch(() => {
      if (active) setAccount(null)
    })
    const connection = new BroadcastChannel('leaf-auth')
    channel.current = connection
    connection.onmessage = () => {
      setAccount(current => current ? null : current)
      setNotice('Your Leaf session changed in another tab. Log in to continue.')
    }
    return () => { active = false; connection.close(); channel.current = null }
  }, [])

  const expired = useCallback(() => {
    setAccount(null)
    setNotice('Your session has ended. Log in to continue.')
  }, [])
  const signedOut = useCallback(() => {
    setAccount(null)
    channel.current?.postMessage('changed')
  }, [])
  const leaveGuest = useCallback(() => { setGuest(false); setNotice('') }, [])

  if (account === undefined) return <main className="account-page" role="status">Opening Leaf…</main>
  if (account) return <AccountLibrary key={account.id} account={account} onExit={signedOut} onExpired={expired}/>
  if (guest) return <ReadingApp account={null} onExit={leaveGuest} onExpired={expired}/>
  return <AccountScreen notice={notice} onGuest={() => setGuest(true)} onAccount={user => {
    setNotice('')
    setAccount(user)
    channel.current?.postMessage('changed')
  }}/>
}

function AccountLibrary({ account, onExit, onExpired }: { account: Account; onExit: () => void; onExpired: () => void }) {
  const [data, setData] = useState<LibraryData | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    getLibrary(account).then(library => { if (active) setData(library) }).catch(err => {
      if (!active) return
      if (err instanceof ApiError && err.status === 401) onExpired()
      else setError('Could not load your library. Check the connection and try again.')
    })
    return () => { active = false }
  }, [account, attempt, onExpired])

  if (data) return <ReadingApp account={account} initial={data} onExit={onExit} onExpired={onExpired}/>
  return <main className="account-page"><section className="panel account-panel">
    {error ? <><p role="alert">{error}</p><button className="btn" onClick={() => {
      setError('')
      setAttempt(value => value + 1)
    }}>Try again</button></> : <p role="status">Loading your library…</p>}
  </section></main>
}

function ReadingApp({ account, initial, onExit, onExpired }: {
  account: Account | null; initial?: LibraryData; onExit: () => void; onExpired: () => void
}) {
  const [state,setState]=useState(() => initial?.state ?? loadState()),[books,setBooks]=useState<Book[]>(() => [...(initial?.books ?? []), ...SAMPLE_BOOKS]),[screen,setScreen]=useState<Screen>('home'),[readerId,setReaderId]=useState(''),[back,setBack]=useState<Exclude<Screen,'reader'>>('home')
  const [policy,setPolicy]=useState<Policy>(DEFAULT_POLICY),[apiOnline,setApiOnline]=useState(false),[storageError,setStorageError]=useState(false),[libraryReady,setLibraryReady]=useState(!!initial),[busy,setBusy]=useState(false),[readerReady,setReaderReady]=useState(false),[toast,setToast]=useState('')
  const [leaving, setLeaving] = useState(false)
  const { flush, syncError } = useAccountProgress(account, state, onExpired)
  const readBook = useCallback((book: Book) => account ? readAccountBook(account, book).catch(error => {
    if (error instanceof ApiError && error.status === 401) onExpired()
    throw error
  }) : readContent(book.id), [account, onExpired])
  const uploadRef=useRef<HTMLInputElement>(null),toastTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),importLock=useRef(false)
  const notify=useCallback((message:string)=>{clearTimeout(toastTimer.current);setToast(message);toastTimer.current=setTimeout(()=>setToast(''),4000)},[])
  useEffect(()=>()=>clearTimeout(toastTimer.current),[])
  useEffect(()=>{if(account)return;let active=true;listBooks().then(items=>{if(active)setBooks([...items.reverse(),...SAMPLE_BOOKS])}).catch(()=>{if(active){setStorageError(true);notify('Browser library storage is unavailable.')}}).finally(()=>{if(active)setLibraryReady(true)});return()=>{active=false}},[account,notify])
  useEffect(()=>{let active=true;const check=()=>fetchPolicy().then(p=>{if(active){setPolicy(p);setApiOnline(true)}}).catch(()=>{if(active)setApiOnline(false)});void check();const interval=setInterval(check,60000);return()=>{active=false;clearInterval(interval)}},[])
  useEffect(()=>{if(account)return;try{saveState(state)}catch{setStorageError(true)}},[account,state])
  useEffect(()=>{if(account)return;const flush=()=>{try{saveState(state)}catch{}};window.addEventListener('pagehide',flush);return()=>window.removeEventListener('pagehide',flush)},[account,state])
  useEffect(()=>{if(screen!=='reader'||!readerReady||leaving)return;let previous=performance.now();const tick=setInterval(()=>{const now=performance.now(),elapsed=now-previous;previous=now;if(document.visibilityState==='visible'&&document.hasFocus()&&elapsed<2500)setState(s=>addSeconds(s,1))},1000);return()=>clearInterval(tick)},[screen,readerReady,readerId,leaving])
  const todayDone=!!state.days[dayKey()]?.done
  const previousDone=useRef(todayDone)
  useEffect(()=>{if(todayDone&&!previousDone.current)notify('Daily reading goal reached!');previousDone.current=todayDone},[todayDone,notify])
  const navigate=useCallback((next:Exclude<Screen,'reader'>)=>{setReaderReady(false);setReaderId('');setScreen(next);window.scrollTo(0,0)},[])
  const open=(id:string)=>{if(screen!=='reader')setBack(screen==='library'?'library':'home');setReaderReady(false);setReaderId(id);setState(s=>({...s,last:id}));setScreen('reader');window.scrollTo(0,0)}
  const updateSettings=useCallback((patch:Partial<Settings>)=>setState(s=>{const settings={...s.settings,...patch};const key=dayKey(),d=s.days[key];return {...s,settings,days:d&&d.seconds>=settings.goal*60?{...s.days,[key]:{...d,done:true}}:s.days}}),[])
  const onPosition=useCallback((id:string,patch:Partial<Position>)=>setState(s=>({...s,positions:{...s.positions,[id]:{...(s.positions[id]||{page:1,marks:[]}),...patch}}})),[])
  const onTotal=useCallback((id:string,total:number)=>setState(s=>{const p=s.positions[id]||{page:1,marks:[]};return {...s,positions:{...s.positions,[id]:{...p,total,page:Math.max(1,Math.min(p.page,total)),marks:p.marks.filter(n=>n<=total)}}}}),[])
  const upload=()=>{if(!busy&&libraryReady)uploadRef.current?.click()}
  const importFiles=async(files:FileList)=>{
    if(importLock.current||!libraryReady)return
    const selected=Array.from(files);if(!selected.length)return
    importLock.current=true;setBusy(true)
    let imported=0;const issues:string[]=[]
    try{for(const file of selected){
      const ext=file.name.split('.').pop()?.toUpperCase() as Format
      if(!policy.allowedFormats.includes(ext)){issues.push(`${file.name}: only PDF and TXT are supported`);continue}
      if(file.size<=0||file.size>policy.maxUploadBytes){issues.push(`${file.name}: empty or exceeds the size limit`);continue}
      try{
        const policyError=apiOnline?await validateImport(ext,file.size):null;if(policyError){issues.push(`${file.name}: ${policyError}`);continue}
        if(ext==='PDF'&&!(await file.slice(0,1024).text()).includes('%PDF-')){issues.push(`${file.name}: not a valid PDF file`);continue}
        const content=ext==='TXT'?await file.text():file
        const book:Book={id:crypto.randomUUID(),title:file.name.replace(/\.[^.]+$/,''),author:'Imported book',type:ext,style:STYLES[(books.length+imported)%STYLES.length],total:typeof content==='string'?textPages(content).length:0}
        const saved = account ? await uploadAccountBook(account, book, file) : book
        if (!account) await saveBook(book,content)
        setBooks(old=>[saved,...old]);imported++
      }catch(e){if(e instanceof ApiError&&e.status===401){onExpired();break}issues.push(`${file.name}: ${e instanceof Error?e.message:'Unable to save'}`)}
    }}finally{setBusy(false);importLock.current=false;if(uploadRef.current)uploadRef.current.value=''}
    if(imported)navigate('library')
    notify([imported?`${imported} book${imported===1?'':'s'} imported`:'',...issues].filter(Boolean).join(' · ')||'No books imported.')
  }
  const current=books.find(b=>b.id===readerId)
  const remove=async()=>{if(!current||current.sample||!window.confirm(`Delete "${current.title}" from your library?`))return;try{if(account) await deleteAccountBook(account,current.id);else await deleteBook(current.id);setBooks(old=>old.filter(b=>b.id!==current.id));setState(s=>{const positions={...s.positions};delete positions[current.id];return {...s,positions,last:s.last===current.id?null:s.last}});navigate('library');notify('Book deleted')}catch(error){if(error instanceof ApiError&&error.status===401)onExpired();else notify('Could not delete this book.')}}
  const exit = async () => {
    if (leaving || busy) return
    if (!account) { onExit(); return }
    setLeaving(true)
    try {
      await flush()
      await signOut(account)
      onExit()
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onExpired()
      else notify('Could not log out. Check the connection and try again.')
    } finally {
      setLeaving(false)
    }
  }
  const accountControls = <button className="textlink" disabled={leaving || busy} onClick={() => void exit()}>
    {leaving ? 'Logging out…' : account ? 'Log out' : 'Log in or register'}
  </button>
  const accountName = account?.username ?? 'Guest reader'
  const controlsBusy=busy||!libraryReady
  return <><div className="app"><aside className="side"><div className="brand"><span className="brand-mark"><Icon name="leaf"/></span>leaf<span style={{color:'#9aa78f'}}>.</span></div><div className="navlabel">YOUR SPACE</div><nav className="nav" aria-label="Main navigation">{NAV.map(([id,title])=><button key={id} className={screen===id||screen==='reader'&&back===id?'active':''} aria-current={screen===id?'page':undefined} onClick={()=>navigate(id)}><Icon name={id}/><span>{title}</span></button>)}</nav><div className="sidebar-bottom"><span className="avatar" aria-hidden="true">{accountName[0].toUpperCase()}</span><div className="account-control"><b className="account-name">{accountName}</b>{accountControls}</div></div></aside><main className={`main ${screen==='reader'?'reader-main':''}`}>
    <div className="mobile-account account-control"><b className="account-name">{accountName}</b>{accountControls}</div>
    {syncError&&<div role="alert" className="storage-warning">Could not save reading progress. Leaf will retry while this page is open.</div>}
    {storageError&&<div role="alert" className="storage-warning">Browser storage is unavailable. Some changes may not survive a reload.</div>}
    {screen==='home'&&<Home signedIn={!!account} books={books} state={state} open={open} library={()=>navigate('library')} streaks={()=>navigate('streaks')} upload={upload} busy={controlsBusy}/>}
    {screen==='library'&&<Library books={books} state={state} open={open} upload={upload} importFiles={f=>void importFiles(f)} busy={controlsBusy} policy={policy}/>}
    {screen==='streaks'&&<Streaks state={state} policy={policy}/>}
    {screen==='settings'&&<SettingsScreen signedIn={!!account} settings={state.settings} update={updateSettings} apiOnline={apiOnline} storageError={storageError}/>}
    {screen==='reader'&&current&&<Reader key={current.id} book={current} readBook={readBook} signedIn={!!account} pos={position(state,current)} state={state} onPosition={onPosition} onTotal={onTotal} updateSettings={updateSettings} onReady={setReaderReady} onBack={()=>navigate(back)} onDelete={()=>void remove()} notify={notify}/>}
    {screen!=='reader'&&<div className="footerline">Leaf · A little reading every day.</div>}
  </main></div><input type="file" ref={uploadRef} accept=".pdf,.txt,application/pdf,text/plain" multiple hidden onChange={e=>{if(e.target.files)void importFiles(e.target.files)}}/><div className={`toast ${toast?'show':''}`} role="status">{toast}</div></>
}
