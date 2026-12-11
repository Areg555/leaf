import { Routes, Route, Navigate } from 'react-router-dom'
import type { Account } from '../api'
import { useReadingApp, type LibraryData } from '../hooks/useReadingApp'
import { Sidebar } from '../components/Sidebar'
import { Reader } from '../components/Reader'
import { Home } from '../pages/Home'
import { Library } from '../pages/Library'
import { Streaks } from '../pages/Streaks'
import { SettingsScreen } from '../pages/SettingsScreen'
import { position } from '../reading'
export function ReadingLayout(props: {account:Account|null;initial?:LibraryData;onExit:()=>void;onExpired:()=>void}) {
  const { account, state, books, screen, back, policy, apiOnline, storageError, libraryReady, busy, toast, leaving, syncError, uploadRef, readBook, notify, navigate, open, updateSettings, onPosition, onTotal, upload, importFiles, current, remove, exit, setReaderReady } = useReadingApp(props)
  const accountControls = <button className="textlink" disabled={leaving || busy} onClick={() => void exit()}>
    {leaving ? 'Logging out…' : account ? 'Log out' : 'Log in or register'}
  </button>
  const accountName = account?.username ?? 'Guest reader'
  const controlsBusy=busy||!libraryReady
  return <><div className="app"><Sidebar screen={screen} back={back} navigate={navigate} accountName={accountName} controls={accountControls}/><main className={`main ${screen==='reader'?'reader-main':''}`}>
    <div className="mobile-account account-control"><b className="account-name">{accountName}</b>{accountControls}</div>
    {syncError&&<div role="alert" className="storage-warning">Could not save reading progress. Leaf will retry while this page is open.</div>}
    {storageError&&<div role="alert" className="storage-warning">Browser storage is unavailable. Some changes may not survive a reload.</div>}
    <Routes>
      <Route path="/" element={<Home signedIn={!!account} books={books} state={state} open={open} library={()=>navigate('library')} streaks={()=>navigate('streaks')} upload={upload} busy={controlsBusy}/>}/>
      <Route path="/library" element={<Library books={books} state={state} open={open} upload={upload} importFiles={f=>void importFiles(f)} busy={controlsBusy} policy={policy}/>}/>
      <Route path="/streaks" element={<Streaks state={state} policy={policy}/>}/>
      <Route path="/settings" element={<SettingsScreen signedIn={!!account} settings={state.settings} update={updateSettings} apiOnline={apiOnline} storageError={storageError}/>}/>
      <Route path="/reader/:bookId" element={current ? <Reader key={current.id} book={current} readBook={readBook} signedIn={!!account} pos={position(state,current)} state={state} onPosition={onPosition} onTotal={onTotal} updateSettings={updateSettings} onReady={setReaderReady} onBack={()=>navigate(back)} onDelete={()=>void remove()} notify={notify}/> : !libraryReady ? <p role="status">Loading your library…</p> : <div className="panel empty">Book not found. <button className="textlink" onClick={()=>navigate('library')}>Return to library</button></div>}/>
      <Route path="*" element={<Navigate to="/" replace/>}/>
    </Routes>
    {screen!=='reader'&&<div className="footerline">Leaf · A little reading every day.</div>}
  </main></div><input type="file" ref={uploadRef} accept=".pdf,.txt,application/pdf,text/plain" multiple hidden onChange={e=>{if(e.target.files)void importFiles(e.target.files)}}/><div className={`toast ${toast?'show':''}`} role="status">{toast}</div></>
}
