 'use client';
import {commessaNumber} from '@/lib/order-groups';
import {useEffect,useState} from 'react';
import {Pencil,Check,X,ChevronDown} from 'lucide-react';
import type {Order} from '@/lib/data';
import {announcePendingEdit} from '@/lib/pending-edits';
export type SaveOrderTitle=(id:string,title:string,previous:string)=>boolean;
export function OrderTitleEditor({order,onSave,expanded,onToggle,controls}:{order:Order;onSave:SaveOrderTitle;expanded?:boolean;onToggle?:()=>void;controls?:string}){
 const [editing,setEditing]=useState(false),[value,setValue]=useState(''),[baseline,setBaseline]=useState(''),[error,setError]=useState('');
 function save(){const title=value.trim();if(!title){setError('Inserisci il titolo del lavoro.');return false;}if(!onSave(order.id,title,baseline)){setError('Titolo aggiornato nel frattempo. Annulla e riapri la modifica.');return false;}setEditing(false);setError('');return true;}
 useEffect(()=>{announcePendingEdit({key:'title-'+order.id,dirty:editing&&value.trim()!==baseline,save});},[editing,value,baseline,order.id,onSave]);
 useEffect(()=>()=>announcePendingEdit({key:'title-'+order.id,dirty:false,save:()=>true}),[order.id]);
 if(!editing)return <div className="order-title-controls">{onToggle?<button type="button" className="order-title-edit" aria-expanded={!!expanded} aria-controls={controls} onClick={onToggle}><ChevronDown size={17} className={expanded?'order-title-chevron expanded':'order-title-chevron'}/><span>{order.title?.trim()||commessaNumber(order)}</span></button>:<span className="order-title-edit">{order.title?.trim()||commessaNumber(order)}</span>}<button type="button" className="icon-btn order-title-pencil" aria-label={(order.title?'Modifica titolo: '+order.title:'Aggiungi titolo')+' · '+commessaNumber(order)} title="Modifica titolo" onClick={()=>{setBaseline(order.title||'');setValue(order.title||'');setError('');setEditing(true);}}><Pencil size={16}/></button></div>;
 return <div className="order-title-editor"><input autoFocus aria-label={'Titolo del lavoro '+commessaNumber(order)} maxLength={200} value={value} onChange={e=>setValue(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();save();}if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setEditing(false);}}}/><button type="button" className="icon-btn" aria-label="Salva titolo" onClick={save}><Check size={18}/></button><button type="button" className="icon-btn" aria-label="Annulla modifica titolo" onClick={()=>setEditing(false)}><X size={18}/></button>{error&&<small role="alert">{error}</small>}</div>;
}
