'use client';
import {createContext,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import {cloud} from '@/lib/supabase';
import {X} from 'lucide-react';
import {OrderToolButton} from './order-tool-icons';
const Context=createContext<{values:Record<string,string>;ready:boolean;error:string;save:(id:string,value:string)=>Promise<void>}|null>(null);
export function AdminCifraProvider({enabled,children}:{enabled:boolean;children:ReactNode}){const [values,setValues]=useState<Record<string,string>>({}),[ready,setReady]=useState(false),[error,setError]=useState('');useEffect(()=>{if(!enabled)return;let live=true;cloud().from('raia_order_admin_values').select('order_id,cifra').then(({data,error})=>{if(!live)return;if(error){setError('Valore non disponibile. Ricarica la pagina.');return;}setValues(Object.fromEntries((data||[]).map(v=>[v.order_id,v.cifra])));setReady(true);});return()=>{live=false;};},[enabled]);async function save(id:string,value:string){if(value&&!/^\d{1,8}$/.test(value))throw Error('Inserisci al massimo 8 cifre.');const result=value?await cloud().from('raia_order_admin_values').upsert({order_id:id,cifra:value,updated_at:new Date().toISOString()}):await cloud().from('raia_order_admin_values').delete().eq('order_id',id);if(result.error)throw Error('Valore non salvato. Riprova.');setValues(v=>({...v,[id]:value}));}return <Context.Provider value={enabled?{values,ready,error,save}:null}>{children}</Context.Provider>;}
export function AdminCifra({orderId,compact=false}:{orderId:string;compact?:boolean}){
 const ctx=useContext(Context);
 const [value,setValue]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[open,setOpen]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null),saved=ctx?.values[orderId]||'';
 useEffect(()=>{setValue(saved);},[saved]);
 useEffect(()=>{if(open)dialog.current?.showModal();},[open]);
 if(!ctx)return null;
 async function save(){
  if(value===saved)return true;
  setBusy(true);setError('');
  try{await ctx!.save(orderId,value);return true;}
  catch(e){setError((e as Error).message);return false;}
  finally{setBusy(false);}
 }
 const message=error||ctx.error;
 const field=<input aria-label="Valore riservato" type="text" inputMode="numeric" maxLength={8} value={value}
  disabled={!ctx.ready||busy} onChange={e=>{if(/^\d{0,8}$/.test(e.target.value))setValue(e.target.value);}}
  onBlur={compact?undefined:()=>void save()} onKeyDown={compact?undefined:e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}}}/>;
 if(!compact)return <label className="admin-cifra" title="Campo riservato agli amministratori">Valore{field}{message&&<small role="alert">{message}</small>}</label>;
 return <>
  <OrderToolButton tool="value" compact className={'btn btn-small order-tool-button'+(saved?' order-heading-has-value':'')}
   label={saved?'Valore riservato: '+saved:'Modifica valore riservato'} onClick={()=>{setValue(saved);setError('');setOpen(true);}}/>
  {open&&<dialog ref={dialog} className="raia-edit-dialog register-value-dialog" aria-label="Valore riservato"
   onCancel={e=>{e.preventDefault();if(!busy)setOpen(false);}}>
   <header><h2>Valore riservato</h2><button type="button" className="icon-btn" aria-label="Chiudi valore" disabled={busy} onClick={()=>setOpen(false)}><X size={18}/></button></header>
   <form onSubmit={async e=>{e.preventDefault();if(!busy&&await save())setOpen(false);}}>
    <label className="form-field">Valore{field}</label>
    {message&&<p role="alert" className="error-text">{message}</p>}
    <div className="register-value-actions"><button type="button" className="btn btn-plain" disabled={busy} onClick={()=>setOpen(false)}>Annulla</button>
     <button type="submit" className="btn btn-primary" disabled={!ctx.ready||busy}>{busy?'Salvataggio…':'Salva'}</button></div>
   </form>
  </dialog>}
 </>;
}
