import { useEffect, useMemo, useRef, useState } from 'react'
import type { PDFDocumentProxy, PDFDocumentLoadingTask, RenderTask } from 'pdfjs-dist'
import type { Book, Position, Settings, State } from '../types'
import { progress, readingMinutes, textPages } from '../reading'
import { sampleText } from '../samples'
import { Icon, Progress } from './Shared'
import { MODES, modeLabel } from '../readingModes'

type Loaded = { kind:'text'; pages:string[] } | { kind:'pdf'; doc:PDFDocumentProxy }
function PdfPage({doc,page,zoom,mode,onError}: {doc:PDFDocumentProxy;page:number;zoom:number;mode:string;onError:(s:string)=>void}) {
  const container=useRef<HTMLDivElement>(null),[width,setWidth]=useState(0)
  const [rendering,setRendering]=useState(true)
  useEffect(()=>{const element=container.current;if(!element)return;const measure=()=>setWidth(Math.max(150,element.clientWidth-32));measure();const observer=new ResizeObserver(measure);observer.observe(element);return()=>observer.disconnect()},[])
  useEffect(()=>{
    if(!width||!container.current)return
    let cancelled=false,task:RenderTask|undefined
    const element=container.current
    const canvas=document.createElement('canvas')
    canvas.setAttribute('aria-label',`PDF page ${page}`);canvas.className='pdf-page';canvas.setAttribute('role','img')
    setRendering(true);onError('')
    element.replaceChildren(canvas)
    ;(async()=>{try{
      const pdfPage=await doc.getPage(page);if(cancelled)return
      const natural=pdfPage.getViewport({scale:1});const scale=Math.min(width/natural.width,1.5)*zoom
      const cssViewport=pdfPage.getViewport({scale})
      const pixelRatio=Math.min(window.devicePixelRatio||1,2,Math.sqrt(16000000/(cssViewport.width*cssViewport.height)))
      const viewport=pdfPage.getViewport({scale:scale*pixelRatio})
      canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height)
      canvas.style.width=`${cssViewport.width}px`;canvas.style.height=`${cssViewport.height}px`
      const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas unavailable')
      task=pdfPage.render({canvasContext:ctx,viewport});await task.promise
      if(!cancelled)setRendering(false)
    }catch(e){if(!cancelled){setRendering(false);onError(e instanceof Error?e.message:'Unable to render this PDF page.')}}})()
    return()=>{cancelled=true;task?.cancel();canvas.remove()}
  },[doc,page,zoom,width,onError])
  return <><div className={`pdf-scroll ${mode}`} ref={container}/>{rendering&&<div className="reader-loading" role="status">Rendering page…</div>}</>
}
export function Reader({book,readBook,signedIn,pos,state,onPosition,onTotal,updateSettings,onReady,onBack,onDelete,notify}: {book:Book;readBook:(book:Book)=>Promise<string|Blob|undefined>;signedIn:boolean;pos:Position;state:State;onPosition:(id:string,patch:Partial<Position>)=>void;onTotal:(id:string,total:number)=>void;updateSettings:(patch:Partial<Settings>)=>void;onReady:(ready:boolean)=>void;onBack:()=>void;onDelete:()=>void;notify:(s:string)=>void}) {
  const [loaded,setLoaded]=useState<Loaded|null>(null),[error,setError]=useState(''),[renderError,setRenderError]=useState(''),[options,setOptions]=useState(false),[marks,setMarks]=useState(false)
  const settings=state.settings
  useEffect(()=>{
    let cancelled=false,task:PDFDocumentLoadingTask|undefined
    onReady(false)
    ;(async()=>{try{
      const content=book.sample?sampleText(book.id):await readBook(book)
      if(cancelled)return
      if(book.type==='TXT'){
        if(typeof content!=='string')throw new Error('Book content is missing. Please import the file again.')
        const pages=textPages(content);onTotal(book.id,pages.length);setLoaded({kind:'text',pages});onReady(true)
      }else{
        if(!(content instanceof Blob))throw new Error('PDF content is missing. Please import it again.')
        const [pdf,worker]=await Promise.all([import('pdfjs-dist'),import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);if(cancelled)return
        pdf.GlobalWorkerOptions.workerSrc=worker.default
        const data=await content.arrayBuffer();if(cancelled)return
        task=pdf.getDocument({data:new Uint8Array(data),cMapUrl:'/pdf-assets/cmaps/',cMapPacked:true,standardFontDataUrl:'/pdf-assets/standard_fonts/',isEvalSupported:false,enableXfa:false})
        const doc=await task.promise;if(cancelled)return
        onTotal(book.id,doc.numPages);setLoaded({kind:'pdf',doc});onReady(true)
      }
    }catch(e){if(!cancelled){setError(e instanceof Error?e.message:'Unable to open the book.');onReady(false)}}})()
    return()=>{cancelled=true;void task?.destroy().catch(()=>{});onReady(false)}
  },[book,readBook,onReady,onTotal])
  const total=loaded?.kind==='text'?loaded.pages.length:loaded?.kind==='pdf'?loaded.doc.numPages:pos.total||book.total
  const page=Math.max(1,Math.min(pos.page,total||1))
  const [pageInput,setPageInput]=useState(String(page))
  useEffect(()=>setPageInput(String(page)),[page])
  const marked=pos.marks.includes(page)
  const changePage=(n:number)=>{if(!loaded||!Number.isFinite(n))return;onPosition(book.id,{page:Math.max(1,Math.min(total,Math.floor(n)))});window.scrollTo({top:0,behavior:'instant'})}
  useEffect(()=>{const listener=(event:KeyboardEvent)=>{if(['INPUT','SELECT','TEXTAREA','BUTTON'].includes((event.target as HTMLElement)?.tagName))return;if(event.key==='ArrowRight'||event.key==='ArrowLeft'){event.preventDefault();changePage(page+(event.key==='ArrowRight'?1:-1))}};window.addEventListener('keydown',listener);return()=>window.removeEventListener('keydown',listener)},[page,total,loaded])
  const toggleMark=()=>{onPosition(book.id,{marks:marked?pos.marks.filter(n=>n!==page):[...pos.marks,page].sort((a,b)=>a-b)});notify(marked?'Bookmark removed':'Bookmark saved')}
  const text=useMemo(()=>loaded?.kind==='text'?loaded.pages[page-1]:'',[loaded,page])
  return <><div className="reader-head"><button className="tool" onClick={onBack} aria-label="Back to library"><Icon name="back"/></button><div className="reader-title"><h2>{book.title}</h2><small>{book.type} · {signedIn?'Saved to your account':'Saved on this device'}</small></div><div className="reader-tools"><button className={`tool ${marked?'on':''}`} disabled={!loaded} onClick={toggleMark} aria-label={marked?'Remove bookmark':'Add bookmark'} title={marked?'Remove bookmark':'Add bookmark'}><Icon name="bookmark"/></button><button className={`tool ${marks?'on':''}`} onClick={()=>setMarks(!marks)} aria-label="Show bookmarks" title="Bookmarks"><Icon name="list"/></button><button className={`tool ${options?'on':''}`} onClick={()=>setOptions(!options)} aria-label="Reading options" title="Reading options"><b>Aa</b></button>{!book.sample&&<button className="tool" onClick={onDelete} aria-label="Delete book" title="Delete book"><Icon name="trash"/></button>}</div></div>{options&&<div className="inline-options"><label>Mode</label>{MODES.map(m=><button key={m} className={settings.mode===m?'selected':''} onClick={()=>updateSettings({mode:m})}>{modeLabel(m)}</button>)}{book.type==='TXT'?<><label>Font</label><button onClick={()=>updateSettings({font:Math.max(14,settings.font-2)})} aria-label="Decrease font">A−</button><span>{settings.font}px</span><button onClick={()=>updateSettings({font:Math.min(36,settings.font+2)})} aria-label="Increase font">A+</button><label>Spacing</label><button onClick={()=>updateSettings({spacing:Math.max(1.2,Math.round((settings.spacing-.2)*10)/10)})} aria-label="Decrease spacing">−</button><button onClick={()=>updateSettings({spacing:Math.min(2.6,Math.round((settings.spacing+.2)*10)/10)})} aria-label="Increase spacing">+</button></>:<><label>Zoom</label><button onClick={()=>updateSettings({zoom:Math.max(.5,settings.zoom-.25)})} aria-label="Zoom out">−</button><span>{Math.round(settings.zoom*100)}%</span><button onClick={()=>updateSettings({zoom:Math.min(3,settings.zoom+.25)})} aria-label="Zoom in">+</button></>}</div>}{marks&&<div className="inline-options bookmark-list"><label>Bookmarks</label>{pos.marks.length?pos.marks.filter(n=>!total||n<=total).map(n=><button key={n} disabled={!loaded} onClick={()=>changePage(n)}>Page {n}</button>):<span className="tiny">No bookmarks yet.</span>}</div>}<div className={`reader-shell ${settings.mode}`}>{error?<div className="reader-message" role="alert"><h3>Unable to open book</h3><p>{error}</p><button className="btn secondary" onClick={onBack}>Back to library</button></div>:!loaded?<div className="reader-message" role="status">Opening book…</div>:loaded.kind==='text'?<article className="reader-page" style={{fontSize:settings.font,lineHeight:settings.spacing}}>{text}</article>:<><PdfPage doc={loaded.doc} page={page} zoom={settings.zoom} mode={settings.mode} onError={setRenderError}/>{renderError&&<div className="reader-message" role="alert">Unable to render page: {renderError}</div>}</>}</div><div className="reader-footer"><button className="btn secondary" disabled={!loaded||page<=1} onClick={()=>changePage(page-1)}><Icon name="back"/>Previous</button><form onSubmit={e=>{e.preventDefault();changePage(Number(pageInput));setPageInput(String(Math.max(1,Math.min(total||1,Math.floor(Number(pageInput)||1)))))}}><label className="tiny" htmlFor="pageinput">Page </label><input id="pageinput" type="number" min={1} max={total||1} disabled={!loaded} value={pageInput} onChange={e=>setPageInput(e.target.value)} onBlur={()=>{if(pageInput!=='')changePage(Number(pageInput));else setPageInput(String(page))}}/> <span className="tiny">{total?`of ${total}`:''}</span></form><button className="btn secondary" disabled={!loaded||page>=total} onClick={()=>changePage(page+1)}>Next<Icon name="arrow"/></button></div><Progress value={progress(book,{...pos,total})}/><div className="reader-status">{readingMinutes(state)} / {settings.goal} min today · {signedIn?'Reading position saved to your account':'Reading position saved on this device'}</div></>
}
