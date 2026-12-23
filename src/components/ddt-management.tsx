'use client';
import {DocumentMonths} from './document-months';
import {useCallback,useEffect,useId,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Pencil,FileText,RefreshCw,Trash2,ExternalLink,ReceiptText} from 'lucide-react';
import {cloud} from '@/lib/supabase';
import {fmtDate,type Store} from '@/lib/data';
import type {DdtItemsPreview} from '@/lib/fic-ddt-preview';
import styles from './document-register.module.css';
import dynamic from 'next/dynamic';
import {useAccess} from './access';
const FicDocumentsPanel=dynamic(()=>import('./fic-documents-panel').then(m=>m.FicDocumentsPanel));
export async function ddtRequest(body?:unknown,page=1,search='',signal?:AbortSignal,year='',month=''){
 const {data:{session}}=await cloud().auth.getSession();if(!session)throw Error('Accedi nuovamente.');
 const r=await fetch('/api/fatture-in-cloud/ddt/manage'+(body?'':'?page='+page+'&search='+encodeURIComponent(search)+(year?'&year='+encodeURIComponent(year):'')+(month?'&month='+month:'')),{method:body?'POST':'GET',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store',signal});
 const data=await r.json();if(!r.ok)throw Error(data.error||'Operazione non riuscita.');
 if(data.removed){window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('raia-ddt-changed'));}return data;
}
const syncRequests=new Map<number,Promise<any>>();
function sync(after:number){if(!syncRequests.has(after))syncRequests.set(after,ddtRequest({action:'sync',after}).finally(()=>syncRequests.delete(after)));return syncRequests.get(after)!;}
export function DdtSync({disabled}:{disabled:boolean}){
 useEffect(()=>{
  if(disabled)return;let stopped=false,after=0,timer:ReturnType<typeof setTimeout>;
  async function tick(){let delay=120000;try{if(!document.hidden&&navigator.onLine){const run=async()=>{const r=await sync(after);after=r.next;};if(navigator.locks)await navigator.locks.request('raia-ddt-sync',{ifAvailable:true},async lock=>{if(lock)await run();});else await run();if(after)delay=15000;}}catch{/* Keep local documents and retry later; never interrupt navigation. */}finally{if(!stopped)timer=setTimeout(tick,delay);}}
  timer=setTimeout(tick,2500);return()=>{stopped=true;clearTimeout(timer);};
 },[disabled]);return null;
}
type Ddt={id:number;number:string;client:string;subject:string;date:string;state:'billed'|'unbilled'|'unknown';invoiceNumber:string;invoiceUrl?:string;invoiceId?:number;pending?:boolean;clientId:number;itemsPreview?:DdtItemsPreview};
type VisiblePreview={ddt:Ddt;row:HTMLElement;pinned:boolean};
const quantityFormat=new Intl.NumberFormat('it-IT',{maximumFractionDigits:6});
function DdtPreview({ddt,row,pinned,id}:{ddt:Ddt;row:HTMLElement;pinned:boolean;id:string}){
 const [fallback,setFallback]=useState<DdtItemsPreview>(),[failed,setFailed]=useState(false);
 const preview=ddt.itemsPreview??fallback;
 useEffect(()=>{
  if(ddt.itemsPreview)return;
  const controller=new AbortController();
  const timer=setTimeout(()=>{
   void ddtRequest({action:'preview',id:ddt.id},1,'',controller.signal)
    .then(data=>{if(!controller.signal.aborted)setFallback(data.itemsPreview);})
    .catch(()=>{if(!controller.signal.aborted)setFailed(true);});
  },200);
  return()=>{clearTimeout(timer);controller.abort();};
 },[ddt.id,ddt.itemsPreview]);
 const rect=row.getBoundingClientRect(),width=Math.min(380,window.innerWidth-24);
 const below=window.innerHeight-rect.bottom-12,above=rect.top-12;
 const showBelow=below>=220||below>=above;
 const position={width,left:Math.min(Math.max(rect.left+10,12),window.innerWidth-width-12),
  maxHeight:Math.max(0,showBelow?below:above),
  ...(showBelow?{top:rect.bottom+4}:{bottom:window.innerHeight-rect.top+4})
 };
 return createPortal(<div id={id} role="region" aria-label={'Contenuto DDT '+ddt.number}
  className={styles.preview+(pinned?' '+styles.previewPinned:'')} style={position}>
  <strong>Contenuto DDT {ddt.number}</strong>
  {preview?.items.length?<ul>{preview.items.map((item,index)=><li key={index}>
   <div><b>{item.name}</b>{item.description&&<small>{item.description}</small>}</div>
   {item.quantity!==null&&<span>{quantityFormat.format(item.quantity)}{item.unit&&' '+item.unit}</span>}
  </li>)}</ul>:<p>{failed?'Anteprima non disponibile.':preview?'Nessuna voce nel DDT.':'Caricamento delle voci…'}</p>}
  {!!preview?.remaining&&<p>Altre {preview.remaining} {preview.remaining===1?'voce':'voci'}</p>}
 </div>,document.body);
}
export function DdtPanel({demo,store,year=''}:{demo:boolean;store:Store;year?:string}){
 const {profile}=useAccess(),admin=profile.role==='admin';
 const [month,setMonth]=useState(''),[monthRevision,setMonthRevision]=useState(0);
 const listYear=month?(year||String(new Date().getFullYear())):year;
 useEffect(()=>setMonth(''),[year]);
 const [selected,setSelected]=useState<Ddt[]>([]),[joinRequest,setJoinRequest]=useState<{ids:number[];group:boolean;key:number}>();
 const [editRequest,setEditRequest]=useState<{id:number;key:number}>();
 const joinKey=useRef(0),previewId=useId();
 const [preview,setPreview]=useState<VisiblePreview>();
 const previewRow=preview?.row;
 useEffect(()=>{
  if(!previewRow)return;
  const close=()=>setPreview(undefined);
  const outside=(event:PointerEvent)=>{
   if(event.target instanceof Node&&!previewRow.contains(event.target)&&!document.getElementById(previewId)?.contains(event.target))close();
  };
  const escape=(event:KeyboardEvent)=>{if(event.key==='Escape')close();};
  window.addEventListener('scroll',close,{passive:true});
  window.addEventListener('resize',close);
  document.addEventListener('pointerdown',outside);
  document.addEventListener('keydown',escape);
  return()=>{
   window.removeEventListener('scroll',close);
   window.removeEventListener('resize',close);
   document.removeEventListener('pointerdown',outside);
   document.removeEventListener('keydown',escape);
  };
 },[previewRow,previewId]);
 const mixedClients=selected.some(ddt=>ddt.clientId!==selected[0].clientId);
 const canJoin=admin&&!demo&&selected.length>0&&!mixedClients;
 const joinHint=mixedClients?'Per unire i DDT, seleziona documenti dello stesso cliente.':'';
 function toggle(ddt:Ddt){
  setPreview(undefined);
  setSelected(previous=>{
   if(previous.some(item=>item.id===ddt.id))return previous.filter(item=>item.id!==ddt.id);
   if(previous.length>=50||ddt.state!=='unbilled'||!ddt.clientId)return previous;
   return [...previous,ddt];
  });
 }
 function join(group:boolean){
  if(!canJoin||busy)return;
  setPreview(undefined);
  setJoinRequest({ids:selected.map(ddt=>ddt.id),group,key:++joinKey.current});
 }
 const [documents,setDocuments]=useState<Ddt[]>([]),[next,setNext]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[search,setSearch]=useState(''),[query,setQuery]=useState(''),[pdf,setPdf]=useState(''),[filter,setFilter]=useState('all'),[loading,setLoading]=useState(false),[total,setTotal]=useState(0);
 const abort=useRef<AbortController|null>(null),sequence=useRef(0);
 const [verifying,setVerifying]=useState(false);
 useEffect(()=>{const timer=setTimeout(()=>setQuery(search.trim()),300);return()=>clearTimeout(timer);},[search]);
 const load=useCallback(async(page=1)=>{
  if(demo)return;abort.current?.abort();const controller=new AbortController();abort.current=controller;const seq=++sequence.current;setLoading(true);setVerifying(false);setError('');
  try{
   const d=await ddtRequest(undefined,page,query,controller.signal,listYear,month);if(seq!==sequence.current)return;
   const fresh:Ddt[]=d.documents.map((v:Ddt)=>({...v,pending:!!v.invoiceId}));
   setDocuments(old=>page>1?[...new Map([...old,...fresh].map(v=>[v.id,v])).values()]:fresh);setNext(d.next);setTotal(d.total||0);setLoading(false);
   const ids=[...new Set(fresh.map(v=>v.invoiceId).filter(Boolean))];
   if(ids.length){setVerifying(true);const result=await ddtRequest({action:'verify-invoices',ids},1,'',controller.signal);if(seq!==sequence.current)return;
    const checked=new Map<number,{id:number;state:Ddt['state'];number:string;url?:string}>(result.invoices.map((v:{id:number;state:Ddt['state'];number:string;url?:string})=>[v.id,v]));
    setDocuments(old=>old.map(v=>{const invoice=v.invoiceId?checked.get(v.invoiceId):undefined;return invoice?{...v,pending:false,state:invoice.state,invoiceNumber:invoice.number,invoiceUrl:invoice.url}:v;}));
   }
  }catch(e){if(!controller.signal.aborted&&seq===sequence.current){setError((e as Error).message);setDocuments(old=>old.map(v=>({...v,pending:false})));}}
  finally{if(seq===sequence.current){setLoading(false);setVerifying(false);}}
 },[demo,query,year,month]);
 useEffect(()=>{setSelected([]);setPreview(undefined);setPdf('');setTotal(0);setMessage('');},[year,month]);
 useEffect(()=>{
  setNext(0);
  void load();
  return()=>{abort.current?.abort();++sequence.current;};
 },[load]);
 useEffect(()=>{
  const changed=()=>{void load();};
  window.addEventListener('raia-ddt-changed',changed);
  return()=>window.removeEventListener('raia-ddt-changed',changed);
 },[load]);
 async function act(d:Ddt,action:'open'|'delete'){
  if(action==='delete'&&!window.confirm(`Eliminare il DDT n. ${d.number} di ${d.client}? Verrà cancellato anche da Fatture in Cloud. Le lavorazioni torneranno disponibili per un nuovo DDT. Le fatture restano invariate.`))return;
  setBusy(true);setError('');setMessage('');setPdf('');try{const r=await ddtRequest({action,id:d.id,confirm:action==='delete'});if(r.removed){setMessage('DDT eliminato e commessa aggiornato.');await load();}else if(r.url)setPdf(r.url);}catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 async function reconcile(){setBusy(true);setError('');setMessage('');let cursor=0,count=0;try{do{const r=await sync(cursor);count+=r.removed;cursor=r.next;}while(cursor);await load();setMonthRevision(v=>v+1);setMessage(count?`${count} DDT cancellati in Fatture in Cloud rimossi dal gestionale.`:'DDT aggiornati: nessuna cancellazione da sincronizzare.');}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 const eligible=(ddt:Ddt)=>ddt.state==='unbilled'&&!!ddt.clientId;
 const visible=documents.filter(d=>filter==='all'||d.state===filter);
 useEffect(()=>{if(filter==='all'||!next||loading||verifying||busy||error||visible.length>=25)return;const timer=setTimeout(()=>{void load(next);},400);return()=>clearTimeout(timer);},[filter,next,loading,verifying,busy,error,visible.length,load]);
 const loadMoreFooter=useRef<HTMLDivElement>(null);
 // Fill the available height once on large screens without fetching every page.
 useEffect(()=>{
  if(filter!=='all'||next!==2||loading||verifying||busy||error||!loadMoreFooter.current||
   typeof IntersectionObserver==='undefined'||!window.matchMedia('(min-width: 1400px) and (min-height: 1050px)').matches)return;
  const observer=new IntersectionObserver(entries=>{
   if(entries.some(entry=>entry.isIntersecting)){observer.disconnect();void load(next);}
  });
  observer.observe(loadMoreFooter.current);
  return()=>observer.disconnect();
 },[filter,next,loading,verifying,busy,error,load]);
 const activePreview=preview&&visible.find(d=>d.id===preview.ddt.id);
 return <>
  <div className={'titlebar '+styles.title}>
   <h1>DDT</h1>
   <button className="btn btn-small btn-primary" disabled={busy||demo} onClick={reconcile}>
    <RefreshCw size={15}/>{busy?'Aggiornamento…':'Sincronizza DDT'}
   </button>
  </div>
  <div className={'workspace-card '+styles.manager}>
   <DocumentMonths endpoint="/api/fatture-in-cloud/ddt/manage" type="delivery_note" year={year} month={month} revision={monthRevision} disabled={demo} onChange={setMonth}/>
   <div className={styles.controls}>
    <div className={styles.filters} aria-label="Filtra DDT">
     {[['all','Tutti'],['unbilled','Da fatturare'],['billed','Fatturati'],['unknown','Da verificare']].map(([value,label])=>
      <button key={value} type="button" className={'btn btn-small '+(filter===value?'btn-primary':'btn-plain')}
       aria-pressed={filter===value} onClick={()=>{setFilter(value);setPreview(undefined);}}>{label}</button>)}
    </div>
    <input type="search" className="picker-search" autoComplete="off" aria-label="Cerca DDT in Fatture in Cloud"
     placeholder="Cerca DDT, cliente o commessa…" value={search} onChange={e=>{setSearch(e.target.value);setPreview(undefined);}}/>
   </div>
   {admin&&<div className={styles.join}>
    <strong aria-live="polite">{joinHint||(selected.length?selected.length+' selezionati · '+selected[0].client:'Seleziona i DDT da unire')}</strong>
    <button className="btn btn-small btn-primary" type="button" disabled={busy||!canJoin}
     title="Mantieni separate le righe dei DDT" onClick={()=>join(false)}>Unisci</button>
    <button className="btn btn-small btn-primary" type="button" disabled={busy||!canJoin}
     title="Accorpa gli articoli tramite Fatture in Cloud" onClick={()=>join(true)}>Unisci e raggruppa</button>
    <button type="button" className="btn btn-small btn-plain" disabled={!selected.length} onClick={()=>setSelected([])}>Annulla selezione</button>
   </div>}
   {demo&&<p className={styles.notice}>La gestione dei DDT richiede l’accesso a Fatture in Cloud.</p>}
   {error&&<p role="alert" className={'error-text '+styles.notice}>{error}</p>}
   {message&&<p role="status" className={styles.notice}>{message}</p>}
   {pdf&&<div className={styles.notice}><a className="btn btn-small btn-primary" href={pdf} target="_blank" rel="noreferrer"><ExternalLink size={14}/>Apri / stampa PDF</a></div>}
   <div className={styles.list}>{visible.map(d=>{
    const checked=selected.some(s=>s.id===d.id),expanded=activePreview?.id===d.id;
    return <article key={d.id} className={styles.row} data-selected={checked}
     onPointerEnter={event=>{
      if(event.pointerType!=='mouse')return;
      const row=event.currentTarget;
      setPreview(current=>current?.pinned?current:{ddt:d,row,pinned:false});
     }}
     onPointerLeave={()=>setPreview(current=>current?.ddt.id===d.id&&!current.pinned?undefined:current)}>
     {admin&&<label className={styles.pick}>
      <input type="checkbox" aria-label={'Seleziona DDT '+d.number} checked={checked}
       disabled={busy||demo||(!checked&&(!eligible(d)||selected.length>=50))} onChange={()=>toggle(d)}/>
     </label>}
     <div className={styles.info}>
      <button type="button" className={styles.number} aria-label={'Mostra contenuto DDT '+d.number}
       aria-expanded={expanded} aria-controls={expanded?previewId:undefined}
       onClick={event=>{
        const row=event.currentTarget.closest('article');
        if(row)setPreview(current=>current?.pinned&&current.ddt.id===d.id?undefined:{ddt:d,row,pinned:true});
       }}>DDT {d.number}</button>
      <span className={styles.client} title={d.client}>{d.client}</span>
      <span className={styles.subject} title={d.subject}>{d.subject||'—'}</span>
      <time className={styles.date} dateTime={d.date||undefined}>{fmtDate(d.date)}</time>
     </div>
     <span data-state={d.state} className={styles.state}
      title="Stato verificato tramite il collegamento del DDT alla fattura in Fatture in Cloud">
      {d.pending?'Verifica fattura…':d.state==='billed'?'Fatturato · n. '+d.invoiceNumber:d.state==='unbilled'?'Da fatturare':'Da verificare'}
     </span>
     <div className={styles.actions}><button type="button" className="icon-btn" title="Modifica DDT" aria-label={'Modifica DDT '+d.number} disabled={busy||demo} onClick={()=>setEditRequest({id:d.id,key:++joinKey.current})}><Pencil size={16}/></button>
      <button type="button" className="icon-btn" title="PDF DDT" aria-label={'PDF DDT '+d.number} disabled={busy||demo} onClick={()=>act(d,'open')}><FileText size={16}/></button>
      {admin&&d.invoiceUrl&&<a className="icon-btn" title="PDF fattura" aria-label={'PDF fattura '+d.invoiceNumber} href={d.invoiceUrl} target="_blank" rel="noreferrer"><ReceiptText size={16}/></a>}
      <button type="button" className={'icon-btn '+styles.delete} title="Elimina DDT" aria-label={'Elimina DDT '+d.number} disabled={busy||demo} onClick={()=>act(d,'delete')}><Trash2 size={16}/></button>
     </div>
    </article>;
   })}</div>
   <div className={styles.footer} ref={loadMoreFooter}>
    <span role="status">{loading?'Caricamento DDT…':verifying?'Verifica fatture collegate…':!visible.length?(next?'Ricerca nelle pagine successive…':'Nessun DDT corrispondente.'):`${documents.length} di ${total} DDT caricati · ${visible.length} visibili`}</span>
    {!!next&&<button className="btn btn-small btn-plain" disabled={busy||loading||verifying} onClick={()=>load(next)}>Carica altri DDT</button>}
   </div>
  </div>
  {preview&&activePreview&&<DdtPreview key={activePreview.id} ddt={activePreview} row={preview.row} pinned={preview.pinned} id={previewId}/>}
  {admin&&selected.length>0&&<div className="ddt-selection-dock" role="region" aria-label="Azioni DDT selezionati">
   <strong>{joinHint||`${selected.length} DDT · ${selected[0].client}`}</strong>
   <button type="button" className="btn btn-small btn-primary" disabled={busy||!canJoin} onClick={()=>join(false)}>Unisci</button>
   <button type="button" className="btn btn-small btn-primary" disabled={busy||!canJoin} onClick={()=>join(true)}>Unisci e raggruppa</button>
   <button type="button" className="btn btn-small btn-plain" onClick={()=>setSelected([])}>Annulla</button>
  </div>}
  <FicDocumentsPanel store={store} demo={demo} editorOnly ddtOnly={!admin} editRequest={editRequest} joinRequest={admin?joinRequest:undefined} onCreated={()=>{setSelected([]);setMonthRevision(v=>v+1);void load();}}/>
 </>;
}
