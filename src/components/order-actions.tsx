 'use client';
import {useRef,useState,useEffect} from 'react';
import {X} from 'lucide-react';
import {OrderToolButton,OrderToolIcon} from './order-tool-icons';
import {type Order,isInvoiced} from '@/lib/data';
import {DeleteOrder} from './delete-order';
export function DeleteWorkButton({order,workId,canDelete,getRevision,compact=false}:{order:Order;workId?:string;compact?:boolean;canDelete:boolean;getRevision:()=>number}){
 const [open,setOpen]=useState(false),dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{if(open)dialog.current?.showModal();},[open]);
 const label=workId?'Elimina riga':'Elimina commessa';
 return <><OrderToolButton tool="delete" label={label} compact={compact} className="job-delete-button" disabled={!canDelete} onClick={()=>setOpen(true)} aria-label={label+': '+(workId?order.lines.find(w=>w.id===workId)?.description:order.title||order.number)}/>{open&&<dialog ref={dialog} className="raia-edit-dialog" onCancel={()=>setOpen(false)}><header><h2>{label}</h2><button type="button" className="icon-btn" aria-label="Chiudi eliminazione" onClick={()=>setOpen(false)}><X size={20}/></button></header><DeleteOrder order={order} workId={workId} canDelete={canDelete} getRevision={getRevision}/></dialog>}</>;
}
export function OrderActions({order,selected,onSelectAll,canDelete,getRevision,compact=false}:{order:Order;selected:string[];compact?:boolean;onSelectAll:(ids:string[],checked:boolean)=>void;canDelete:boolean;getRevision:()=>number}){
 const eligible=order.lines.filter(w=>!isInvoiced(w)),ids=eligible.map(w=>w.id),count=ids.filter(id=>selected.includes(id)).length,checkbox=useRef<HTMLInputElement>(null);
 useEffect(()=>{if(checkbox.current)checkbox.current.indeterminate=count>0&&count<ids.length;},[count,ids.length]);
 return <div className="order-actions"><label className={compact?'order-heading-icon order-heading-select':undefined} data-order-tool={compact?'select':undefined} title="Seleziona tutte le righe"><input ref={checkbox} type="checkbox" aria-label={'Seleziona tutte le righe di '+(order.title||order.number)} checked={ids.length>0&&count===ids.length} disabled={!ids.length} onChange={e=>onSelectAll(ids,e.target.checked)}/>{compact?<OrderToolIcon tool="select"/>:'Seleziona tutto'}</label><DeleteWorkButton order={order} compact={compact} canDelete={canDelete} getRevision={getRevision}/></div>;
}
