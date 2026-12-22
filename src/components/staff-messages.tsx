'use client';
import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import {Mail,Send,X,CheckCheck,Clock3} from 'lucide-react';
import {cloud} from '@/lib/supabase';
import {yearBounds} from '@/lib/calendar-year';
const boxes=['Raffaella','Antonio','Alessandro'] as const;
type Box=typeof boxes[number];
type Message={id:string;mailbox:Box;body:string;sent_at:string;expires_at:string;read_at:string|null};
type Count={mailbox:Box;total:number;unread:number};
const date=(value:string)=>new Date(value).toLocaleString('it-IT',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});
const Context=createContext<{counts:Count[];open:(box:Box,year?:string)=>void;refresh:()=>Promise<void>;admin:boolean;demo:boolean;error:string}>({counts:[],open:()=>{},refresh:async()=>{},admin:false,demo:true,error:''});
export function StaffMessagesProvider({children,admin,demo}:{children:ReactNode;admin:boolean;demo:boolean}){
 const [counts,setCounts]=useState<Count[]>([]),[mailbox,setMailbox]=useState<{box:Box;year:string}|null>(null),[error,setError]=useState('');const pending=useRef(false);
 const refresh=useCallback(async()=>{if(demo||pending.current)return;pending.current=true;try{const r=await cloud().rpc('raia_message_counts');if(r.error)throw r.error;setCounts(r.data||[]);setError('');}catch{setError('Messaggi non disponibili. Riprova.');}finally{pending.current=false;}},[demo]);
 useEffect(()=>{void refresh();const tick=()=>{if(!document.hidden)void refresh();};const timer=setInterval(tick,30000);window.addEventListener('focus',tick);document.addEventListener('visibilitychange',tick);return()=>{clearInterval(timer);window.removeEventListener('focus',tick);document.removeEventListener('visibilitychange',tick);};},[refresh]);
 return <Context.Provider value={{counts,open:(box,year='')=>setMailbox({box,year}),refresh,admin,demo,error}}>{children}{mailbox&&<MessageDialog key={mailbox.box+mailbox.year} box={mailbox.box} year={mailbox.year} close={()=>setMailbox(null)}/>}</Context.Provider>;
}
export function MessageBoxes(){const {counts,open,error,demo}=useContext(Context);return <div className="message-boxes" aria-label="Messaggi per lo staff">{boxes.map(box=>{const c=counts.find(c=>c.mailbox===box);return <button type="button" key={box} className={'message-box '+(c?.unread?'has-unread':'')} onClick={()=>open(box)} aria-label={`${box}: ${c?.unread||0} messaggi non letti, ${c?.total||0} totali`} title={error||'Apri i messaggi'}><span className="message-box-name"><Mail size={15}/>{box}</span><span className="message-box-counts"><span><b>{error?'—':c?.unread??(demo?0:'…')}</b> non letti</span><span><b>{error?'—':c?.total??(demo?0:'…')}</b> totali</span></span></button>;})}</div>;}
function MessageDialog({box,year,close}:{box:Box;year:string;close:()=>void}){
 const {admin,demo,refresh}=useContext(Context),dialog=useRef<HTMLDialogElement>(null),scroll=useRef<HTMLDivElement>(null);
 const [messages,setMessages]=useState<Message[]>([]),[loading,setLoading]=useState(false),[error,setError]=useState(''),[limit,setLimit]=useState(100),[more,setMore]=useState(false),[clock,setClock]=useState(Date.now());const pending=useRef(false);
 const load=useCallback(async()=>{if(demo||pending.current)return;pending.current=true;setLoading(true);try{
  const bounds=messageYearBounds(year);
  let query=cloud().from('raia_messages').select('id,mailbox,body,sent_at,expires_at,read_at').eq('mailbox',box);
  if(bounds)query=query.gte('sent_at',bounds.start).lt('sent_at',bounds.end);
  const r=await query.order('sent_at',{ascending:false}).order('id').limit(limit+1);if(r.error)throw r.error;setMessages((r.data||[]).slice(0,limit));setMore((r.data||[]).length>limit);setError('');}catch{setError('Impossibile caricare i messaggi. Riprova.');}finally{pending.current=false;setLoading(false);}},[box,demo,limit,year]);
 useEffect(()=>{dialog.current?.showModal();const previous=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=previous;};},[]);
 useEffect(()=>{void load();const timer=setInterval(()=>{setClock(Date.now());if(!document.hidden)void load();},30000);return()=>clearInterval(timer);},[load]);
 useEffect(()=>{if(admin||demo||!scroll.current||!('IntersectionObserver' in window))return;const ids=new Set<string>();let timer:ReturnType<typeof setTimeout>|undefined;let live=true;
  const observer=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){ids.add((e.target as HTMLElement).dataset.messageId!);observer.unobserve(e.target);}if(ids.size&&!timer)timer=setTimeout(async()=>{timer=undefined;const batch=[...ids].slice(0,100);ids.clear();const r=await cloud().rpc('raia_read_messages',{message_ids:batch}).then(r=>r,()=>({error:true}));if(!live)return;if(r.error)setError('Lettura non salvata. Riprova ad aprire la casella.');else{setMessages(old=>old.map(m=>batch.includes(m.id)?{...m,read_at:new Date().toISOString()}:m));void refresh();}},700);},{root:scroll.current,threshold:0.01});
  scroll.current.querySelectorAll('[data-unread="true"]').forEach(el=>observer.observe(el));return()=>{live=false;observer.disconnect();if(timer)clearTimeout(timer);};
 },[messages,admin,demo,refresh]);
 const visible=messages.filter(m=>Date.parse(m.expires_at)>clock);
 return <dialog ref={dialog} className="staff-message-dialog" aria-labelledby="mailbox-heading" onCancel={close}><header><div className="mailbox-symbol"><Mail size={23}/></div><div><span className="eyebrow">MESSAGGI DELLA DIREZIONE</span><h2 id="mailbox-heading">{box}</h2><p>{admin?'Anteprima: non modifica i messaggi non letti.':'I messaggi visualizzati vengono segnati come letti.'}</p></div><button type="button" className="icon-btn" onClick={close} aria-label="Chiudi messaggi"><X size={21}/></button></header><div className="staff-message-scroll" ref={scroll}>{error&&<p role="alert" className="error-text">{error}<button className="btn btn-small" onClick={load}>Riprova</button></p>}{loading&&!messages.length&&<p role="status">Caricamento messaggi…</p>}{!visible.length&&!loading&&!error&&<div className="mailbox-empty"><Mail size={32}/><h3>Nessun messaggio</h3><p>Qui compariranno le comunicazioni per {box}.</p></div>}{visible.map(m=><article key={m.id} className={'staff-message '+(!m.read_at?'is-unread':'')} data-message-id={m.id} data-unread={!m.read_at}><div className="staff-message-meta"><strong>Direzione</strong><time dateTime={m.sent_at}>{date(m.sent_at)}</time><span>{m.read_at?<><CheckCheck size={14}/>Letto</>:'Nuovo'}</span></div><p>{m.body}</p><small><Clock3 size={13}/>Disponibile fino al {date(m.expires_at)}</small></article>)}{more&&<button className="btn btn-plain" disabled={loading} onClick={()=>setLimit(v=>v+100)}>Carica messaggi precedenti</button>}</div><footer>Ogni messaggio resta disponibile per 7 giorni dall’invio.<button className="btn btn-primary" onClick={close}>Chiudi</button></footer></dialog>;
}
function messageYearBounds(year:string){
 const bounds=yearBounds(year);
 // January 1 in Europe/Rome is CET.
 return bounds?{start:bounds.start+'T00:00:00+01:00',end:String(Number(year)+1)+'-01-01T00:00:00+01:00'}:null;
}
export function AdminMessages({year=''}:{year?:string}){

 const {admin,demo,counts,open,refresh}=useContext(Context);const [box,setBox]=useState<Box>('Raffaella'),[body,setBody]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState('');const request=useRef<{id:string;box:Box;body:string}|null>(null);
 const [yearCounts,setYearCounts]=useState<{year:string;counts:Count[]|null}>();
 useEffect(()=>{
  if(!admin||demo)return;
  const bounds=messageYearBounds(year);
  if(!bounds)return;
  let live=true;
  const load=async()=>Promise.all(boxes.map(async mailbox=>{
   const query=()=>cloud().from('raia_messages').select('id',{head:true,count:'exact'}).eq('mailbox',mailbox).gte('sent_at',bounds.start).lt('sent_at',bounds.end);
   const [total,unread]=await Promise.all([query(),query().is('read_at',null)]);
   if(total.error||unread.error)throw new Error('Conteggi dei messaggi non disponibili.');
   return {mailbox,total:total.count||0,unread:unread.count||0};
  }));
  void load().then(result=>{if(live)setYearCounts({year,counts:result});},()=>{if(live)setYearCounts({year,counts:null});});
  return()=>{live=false;};
 },[admin,demo,year,counts]);
 const visibleCounts=year?(yearCounts?.year===year?yearCounts.counts:null):counts;
 if(!admin)return null;
 async function send(){if(!body.trim()||busy||demo)return;setBusy(true);setError('');setNotice('');const text=body.trim();if(!request.current||request.current.box!==box||request.current.body!==text)request.current={id:crypto.randomUUID(),box,body:text};try{const r=await cloud().rpc('raia_send_message',{message_id:request.current.id,target_box:box,message_body:text});if(r.error)throw r.error;setBody('');request.current=null;setNotice(`Messaggio inviato a ${box}. Sarà eliminato automaticamente dopo 7 giorni.`);await refresh();}catch{setError('Invio non confermato. Riprova: lo stesso messaggio non verrà duplicato.');}finally{setBusy(false);}}
 return <><div className="eyebrow">COMUNICAZIONI INTERNE</div><div className="titlebar"><div><h1>Messaggi</h1><p>Una comunicazione chiara, nella casella giusta.</p></div></div><div className="message-admin-layout"><section className="workspace-card message-compose"><h2>Scrivi allo staff</h2><p>Gli operatori possono leggere, senza rispondere.</p><form onSubmit={e=>{e.preventDefault();void send();}}><fieldset disabled={busy||demo}><label className="form-field">Destinatario<select value={box} onChange={e=>setBox(e.target.value as Box)}>{boxes.map(b=><option key={b}>{b}</option>)}</select></label><label className="form-field">Messaggio<textarea required maxLength={5000} rows={9} value={body} onChange={e=>setBody(e.target.value)} placeholder="Scrivi qui la comunicazione…"/></label><div className="message-compose-footer"><small>{body.length}/5000 · Scadenza dopo 7 giorni</small><button className="btn btn-primary" disabled={!body.trim()||busy||demo}><Send size={16}/>{busy?'Invio…':'Invia messaggio'}</button></div></fieldset></form>{demo&&<p>Accedi per inviare messaggi.</p>}{error&&<p role="alert" className="error-text">{error}</p>}{notice&&<p role="status" className="message-success">{notice}</p>}</section><aside className="message-admin-boxes"><h2>Le tre caselle</h2>{boxes.map(b=>{const count=visibleCounts?.find(c=>c.mailbox===b);return <button className="workspace-card" key={b} onClick={()=>open(b,year)}><span className="mailbox-symbol"><Mail size={21}/></span><strong>{b}</strong><span>{count?.unread??(demo?0:'—')} non letti · {count?.total??(demo?0:'—')} totali</span><small>Apri anteprima →</small></button>;})}<p>Le letture sono condivise per casella. La tua anteprima non segna i messaggi come letti.</p></aside></div></>;
}
