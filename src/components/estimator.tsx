'use client';
import {useEffect,useRef,useState} from 'react';
import {Star,Copy,LogOut} from 'lucide-react';
import {cloud} from '@/lib/supabase';
import {type Store,money} from '@/lib/data';
import {emptySpec,type BookSpec} from '@/lib/book-spec';
import {bookPrice} from '@/lib/book-pricing';
import {validPdf} from '@/lib/quote-upload';
import {SearchableSelect} from './searchable-select';
import {BookConfigurator,BookPriceSummary,EstimatorSections,ObjectsPlaceholder,type ExtraFiles} from './book-configurator';
import {SpecSummary} from './quote-components';
import './estimator.css';

type Row={id:string;client_id:string;assigned_to:string;spec:BookSpec;state:string;favorite:boolean;created_at:string};
type Result={rows:Row[];more:boolean;code:string;state:string;uploads:{path:string;token:string}[]};
type Staff={db:Store;admin:boolean;demo:boolean;canSubmit:boolean;onCreated:()=>void};
async function call(code:string,body:object):Promise<Result>{
 const headers:Record<string,string>={'Content-Type':'application/json'};
 if(code)headers['x-book-code']=code;
 else headers.Authorization='Bearer '+(await cloud().auth.getSession()).data.session?.access_token;
 const res=await fetch('/api/preventivatore',{method:'POST',headers,body:JSON.stringify(body)});
 const result=await res.json();
 if(!res.ok)throw Error(result.error||'Servizio non disponibile');
 return result;
}
export function ClientPortal(){
 const [code,setCode]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 return <main className="raia-books"><header><img src="/images/raia-logo-transparent.png" alt="RAIA" width="116"/>{code&&<button className="btn btn-plain" onClick={()=>setCode('')}><LogOut size={16}/> Esci</button>}</header>
 {code?<Estimator code={code}/>:<form className="book-login portal-card" onSubmit={async e=>{
  e.preventDefault();const key=String(new FormData(e.currentTarget).get('code')).trim();
  if(!key)return;
  setBusy(true);setError('');
  try{await call(key,{op:'history'});setCode(key);}catch(e){setError(e instanceof Error?e.message:'Accesso non riuscito. Contatta RAIA.');}finally{setBusy(false);}
 }}>
 <div className="eyebrow">Area clienti</div><h1>Preventivatore</h1>
 <p>Calcola il costo di stampa, salva i tuoi progetti e invia un ordine senza pagamento online.</p>
 <label className="form-field">Codice personale RAIA<input name="code" type="password" autoComplete="current-password" required maxLength={60} placeholder="Incolla il codice ricevuto"/></label>
 <button className="btn btn-primary" disabled={busy}>{busy?'Verifica…':'Accedi'}</button>
 {error&&<p role="alert">{error}</p>}</form>}
 </main>;
}
export function Estimator({staff,code=''}:{staff?:Staff;code?:string}){
 const [spec,setSpec]=useState<BookSpec>({...emptySpec}),[section,setSection]=useState<'books'|'objects'>('books');
 const [client,setClient]=useState(''),[agent,setAgent]=useState(''),[key,setKey]=useState('');
 const [files,setFiles]=useState<ExtraFiles>({}),[preview,setPreview]=useState<'book'|'cover'>('book'),[url,setUrl]=useState('');
 const [history,setHistory]=useState<Row[]|null>(null),[page,setPage]=useState(0),[more,setMore]=useState(false),[favorites,setFavorites]=useState(false);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[accepted,setAccepted]=useState(false);
 const [generation,setGeneration]=useState(0);
 const request=useRef(''),saving=useRef(''),lock=useRef(false);
 const top=useRef<HTMLElement>(null);
 const books=[spec,...spec.additionalBooks||[]];
 const pdf=files[0]?.[preview];
 useEffect(()=>{const u=pdf?URL.createObjectURL(pdf.slice(0,pdf.size,'application/pdf')):'';setUrl(u);return()=>{if(u)URL.revokeObjectURL(u);};},[pdf]);
 function changed(){request.current='';saving.current='';setAccepted(false);setMessage('');}
 function reset(row?:Row){
  changed();setSpec(row?{...row.spec,pricing:undefined}:{...emptySpec});setFiles({});setGeneration(g=>g+1);
  setAgent(row?.assigned_to||'');setClient(row?.client_id||'');setKey('');setSection('books');setHistory(null);
  top.current?.scrollIntoView({block:'start'});
 }
 async function run(task:()=>Promise<void>){
  if(lock.current)return;
  lock.current=true;setBusy(true);setMessage('');
  try{await task();}catch(e){setMessage(e instanceof Error?e.message:'Riprova tra poco.');}finally{lock.current=false;setBusy(false);}
 }
 async function list(n=0,star=false){
  const res=await call(code,{op:'history',page:n,favorites:star});
  setPage(n);setHistory(res.rows);setMore(res.more);setFavorites(star);
 }
 async function access(op:'issue'|'revoke'){
  if(!confirm(op==='issue'?'Generare un nuovo codice? Il precedente smetterà di funzionare.':'Revocare l’accesso per questo cliente?'))return;
  const res=await call(code,{op,client});setKey(res.code);
  setMessage(res.code?'Codice valido 90 giorni. Copialo ora e consegnalo in privato.':'Accesso revocato.');
 }
 async function choose(index:number,kind:'book'|'cover',file?:File){
  if(!file)return;
  changed();
  const valid=await validPdf(file);
  setFiles(old=>({...old,[index]:{...old[index],[kind]:valid?file:undefined}}));
  if(!valid)setMessage('Scegli un PDF valido, massimo 20 MB.');
 }
 const ready=books.every(b=>b.title.trim())&&!!bookPrice(spec).price&&(!staff||!!client&&!staff.demo);
 const complete=books.every((_,i)=>files[i]?.book&&files[i]?.cover);
 async function submit(order:boolean){
  if(!ready||order&&(!complete||!accepted))return;
  const ref=order?request:saving;
  ref.current ||=crypto.randomUUID();
  const data={id:ref.current,client,agent,spec};
  const res=await call(code,{...data,op:order?'start':'save'});
  if(!order){setMessage('Preventivo salvato nello storico.');return;}
  if(res.state!=='ordered'){
   if(res.state!=='uploading')throw Error('Impossibile iniziare il caricamento.');
   for(const [i,upload] of res.uploads.entries()){
    const file=files[Math.floor(i/2)][i%2?'cover':'book']!;
    const {error}=await cloud().storage.from('raia-customer-files').uploadToSignedUrl(upload.path,upload.token,file,{contentType:'application/pdf',upsert:false});
    if(error&&!/already exists|duplicate/i.test(error.message))throw Error('Caricamento interrotto. Riprova con gli stessi file.');
   }
   await call(code,{...data,op:'finish'});
  }
  reset();setMessage(staff?'Commessa confermata. La trovi in Panoramica, tra i libri.':'Ordine ricevuto. RAIA verificherà i file. Nessun pagamento effettuato.');staff?.onCreated();
 }
 const controls=<div className="book-tools">
  <button className="btn btn-plain" disabled={busy} onClick={()=>setHistory(null)}>Preventivatore</button>
  <button className="btn btn-plain" disabled={busy||staff?.demo} onClick={()=>run(()=>list())}>Storico preventivi</button>
  <button className="btn btn-plain" disabled={busy||staff?.demo} onClick={()=>run(()=>list(0,true))}><Star size={15}/> Frequenti</button>
 </div>;
 return <section ref={top} className="staff-estimator book-work">
 <div className="eyebrow">{staff?'Area staff':'Area clienti'} · Stampa</div>
 <div className="titlebar"><h1>{history?favorites?'Frequenti':'Storico preventivi':'Preventivatore'}</h1>{controls}</div>
 {staff?.demo&&<p>Modalità demo · solo calcolo</p>}
 {message&&<div role="status" className="book-message">{message}</div>}
 {history?<section className="portal-card">
 {!history.length&&<p>{favorites?'Usa la stella nello storico per ritrovare qui i tuoi progetti.':'Nessun preventivo salvato.'}</p>}
 {history.map(row=><article className="book-row" key={row.id}>
 <button className="btn btn-plain" disabled={busy} aria-label="Frequente" aria-pressed={row.favorite} onClick={()=>run(async()=>{
 await call(code,{op:'favorite',id:row.id,favorite:!row.favorite});await list(history.length===1&&favorites?Math.max(0,page-1):page,favorites);
 })}><Star size={19} fill={row.favorite?'currentColor':'none'}/></button>
 <div><strong>{row.spec.title}</strong><small>{staff&&staff.db.clients.find(c=>c.id===row.client_id)?.name} · {new Date(row.created_at).toLocaleDateString('it-IT')} · {row.state==='ordered'?'Ordine inviato':'Preventivo'}</small>
 <details><summary>Dettagli</summary><SpecSummary spec={row.spec}/>{row.spec.additionalBooks?.map((b,i)=><SpecSummary key={i} spec={b}/>)}<BookPriceSummary snapshot={row.spec.pricing}/></details></div>
 <b>{money(row.spec.pricing!.totalNet)} + IVA</b>
 <button className="btn btn-plain" disabled={busy} onClick={()=>{reset(row);setMessage('Dati copiati al listino corrente. Per ordinare carica i PDF aggiornati.');}}><Copy size={15}/> Riprendi</button>
 </article>)}
 <div className="book-tools">{page>0&&<button className="btn" disabled={busy} onClick={()=>run(()=>list(page-1,favorites))}>Precedenti</button>}{more&&<button className="btn" disabled={busy} onClick={()=>run(()=>list(page+1,favorites))}>Successivi</button>}</div>
 </section>:<>
 <EstimatorSections section={section} onChange={s=>{if(!busy)setSection(s);}}/>
 {section==='objects'?<ObjectsPlaceholder/>:<div className="portal-layout">
 <fieldset className="portal-card" disabled={busy}>
 {staff&&<><h2>Cliente e responsabile</h2><div className="grid-form">
 <label className="form-field">Cliente<SearchableSelect required value={client} onChange={e=>{changed();setClient(e.target.value);setKey('');}}><option value="">Scegli un cliente</option>{staff.db.clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</SearchableSelect></label>
 <label className="form-field">Operatore<SearchableSelect value={agent} onChange={e=>{changed();setAgent(e.target.value);}}><option value="">Non assegnato</option>{staff.db.operators.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</SearchableSelect></label>
 </div>
 {staff.admin&&!staff.demo&&<details className="book-access"><summary>Accesso cliente</summary>
 <p>Seleziona il cliente e condividi il link con il codice personale. Un solo codice attivo per cliente.</p>
 <a href="/preventivatore" target="_blank" rel="noopener">Apri area clienti ↗</a>
 <div className="book-tools"><button disabled={!client} className="btn btn-plain" onClick={()=>run(()=>access('issue'))}>Genera codice</button><button disabled={!client} className="btn btn-plain" onClick={()=>run(()=>access('revoke'))}>Revoca</button></div>
 {key&&<><label className="form-field">Codice personale<input readOnly value={key} onFocus={e=>e.target.select()}/></label>
 <button className="btn btn-primary" onClick={()=>run(async()=>{await navigator.clipboard.writeText(location.origin+'/preventivatore\nCodice RAIA: '+key);setMessage('Link e codice copiati.');})}>Copia link e codice</button></>}
 </details>}</>}
 <h2>Caratteristiche del libro</h2>
 <div key={generation}><BookConfigurator spec={spec} onChange={next=>{changed();setSpec(next);setFiles(old=>Object.fromEntries(Object.entries(old).filter(([i])=>Number(i)<=(next.additionalBooks?.length||0))));}} files={Object.fromEntries(books.slice(1).map((_,i)=>[i,files[i+1]]))} onFile={(i,k,f)=>choose(i+1,k,f)}/>
 <BookPriceSummary spec={spec}/>
 <button className="btn btn-primary" disabled={!ready} onClick={()=>run(()=>submit(false))}>Salva preventivo</button>
 <h2>Ordine senza pagamento</h2>
 {(['book','cover'] as const).map(kind=><label className="portal-upload" key={kind}><strong>{kind==='book'?'Interno libro':'Copertina'} · titolo 1</strong><span>{files[0]?.[kind]?.name||'PDF, massimo 20 MB'}</span><input type="file" accept="application/pdf,.pdf" onChange={e=>choose(0,kind,e.target.files?.[0])}/></label>)}</div>
 <label className="portal-check"><input type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)}/>Confermo dati e PDF di tutti i titoli</label>
 <button className="btn btn-primary" disabled={!ready||!accepted||!complete||staff&&!staff.canSubmit} onClick={()=>run(()=>submit(true))}>{busy?'Attendi…':staff?'Crea commessa confermata':'Invia ordine senza pagare'}</button>
 </fieldset>
 <aside className="portal-card portal-preview">{staff&&<Spines books={books}/>}
 <h2>Anteprima e riepilogo</h2><div className="portal-actions"><button className="btn btn-plain" onClick={()=>setPreview('book')}>Interno</button><button className="btn btn-plain" onClick={()=>setPreview('cover')}>Copertina</button></div>
 {url?<iframe title="Anteprima PDF" src={url+'#view=FitH'}/>:<div className="portal-placeholder">Carica i PDF per sfogliarli qui.</div>}<SpecSummary spec={spec}/></aside>
 </div>}</>}</section>;
}
function Spines({books}:{books:BookSpec[]}){
 const [rates,setRates]=useState<Record<string,string>>({});
 useEffect(()=>{try{setRates(JSON.parse(localStorage.getItem('raia-spines-v1')||'{}')||{});}catch{}},[]);
 function calibrate(key:string,value:string){
  const next={...rates,[key]:value};
  setRates(next);
  try{localStorage.setItem('raia-spines-v1',JSON.stringify(next));}catch{}
 }
 return <section className="book-access"><h2>Dorso stimato</h2>
 {books.map((b,i)=>{
  const key=b.paper+' · '+b.paperWeight+' g/m²';
  const rate=rates[key]??(b.paper==='Uso mano'?String(Number((0.06*b.paperWeight/80).toFixed(5))):'');
  return <div key={i} className="book-spine"><label className="form-field">{b.title||'Titolo '+(i+1)} · {key}
  <input aria-label={'cm per pagina '+key} placeholder="cm per pagina" type="number" step="any" min="0" value={rate} onChange={e=>calibrate(key,e.target.value)}/></label>
  <b>{Number(rate)>0?(b.pages*Number(rate)).toLocaleString('it-IT',{maximumFractionDigits:3})+' cm':'Da calibrare'}</b></div>;
 })}
 <small>cm per pagina × pagine. Uso mano stimata in proporzione alla grammatura. Verifica i coefficienti con la legatoria. Coefficienti salvati su questo dispositivo.</small></section>;
}
