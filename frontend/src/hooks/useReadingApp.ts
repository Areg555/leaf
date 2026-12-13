import { useCallback, useEffect, useRef, useState } from 'react'
import type { Book, Format, Policy, Position, Screen, Settings, State } from '../types'
import { DEFAULT_POLICY } from '../types'
import { SAMPLE_BOOKS } from '../samples'
import { addSeconds, dayKey, loadState, saveState, textPages } from '../reading'
import { deleteBook, listBooks, readContent, saveBook } from '../storage'
import { ApiError, deleteAccountBook, fetchPolicy, readAccountBook, signOut, uploadAccountBook, validateImport } from '../api'
import type { Account } from '../api'
import { useAccountProgress } from '../accountProgress'
import { matchPath, useLocation, useNavigate } from 'react-router-dom'
const STYLES=['botanical','dusk','night','clay','slate']
export type LibraryData = { books: Book[]; state: State }
export function useReadingApp({ account, initial, onExit, onExpired }: {
  account: Account | null; initial?: LibraryData; onExit: () => void; onExpired: () => void
}) {
  const [state,setState]=useState(() => initial?.state ?? loadState()),[books,setBooks]=useState<Book[]>(() => [...(initial?.books ?? []), ...SAMPLE_BOOKS])
  const routerNavigate = useNavigate()
  const location = useLocation()
  const match = matchPath('/reader/:bookId', location.pathname)
  const readerId = match?.params.bookId ?? ''
  const screen: Screen = match ? 'reader' : location.pathname === '/library' ? 'library' : location.pathname === '/streaks' ? 'streaks' : location.pathname === '/settings' ? 'settings' : 'home'
  const back: 'library' | 'home' = location.state?.from === 'library' ? 'library' : 'home'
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
  const navigate=useCallback((next:Exclude<Screen,'reader'>)=>{setReaderReady(false);routerNavigate(next==='home'?'/':`/${next}`);window.scrollTo(0,0)},[routerNavigate])
  const open=(id:string)=>{setReaderReady(false);routerNavigate(`/reader/${encodeURIComponent(id)}`,{state:{from:screen==='library'?'library':screen==='reader'?back:'home'}});window.scrollTo(0,0)}
  useEffect(()=>{if(readerId && books.some(book=>book.id===readerId))setState(s=>s.last===readerId?s:{...s,last:readerId})},[readerId,books])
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
  const remove=async()=>{if(!current||current.sample||!window.confirm(`Delete "${current.title}" and its notebook entries from your library?`))return;try{if(account) await deleteAccountBook(account,current.id);else await deleteBook(current.id);setBooks(old=>old.filter(b=>b.id!==current.id));setState(s=>{const positions={...s.positions};delete positions[current.id];return {...s,positions,last:s.last===current.id?null:s.last}});navigate('library');notify('Book deleted')}catch(error){if(error instanceof ApiError&&error.status===401)onExpired();else notify('Could not delete this book.')}}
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
  return { account, state, books, screen, back, policy, apiOnline, storageError, libraryReady, busy, toast, leaving, syncError, uploadRef, readBook, notify, navigate, open, updateSettings, onPosition, onTotal, upload, importFiles, current, remove, exit, setReaderReady }
}
