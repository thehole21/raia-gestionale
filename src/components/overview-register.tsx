'use client';
import {orderEntryLabel} from '@/lib/order-entry-label';
import {useOrderWindow} from './order-window';
import {useMemo,useState} from 'react';
import {ProcessSelect, ProcessBadge} from './process-controls';
import {SearchableSelect} from './searchable-select';
import {workDdtNumber} from '@/lib/delivery-selection';

import {QuantityEditor,DueEditor,DeliveryEditor} from './inline-work-fields';
import {OperatorPicker} from './operator-picker';
import {memo} from 'react';
import {SupplierSelect} from './supplier-select';
import type {Supplier} from '@/lib/suppliers';
import {bookProduction} from '@/lib/work-categories';
import {BillingMark} from './billing-mark';
import {OrderTitleEditor,type SaveOrderTitle} from './order-title-editor';
import {type ReactNode} from 'react';
import {ChevronRight,ArrowUpRight,AlertTriangle} from 'lucide-react';
import {type Operator,type Work,type WorkRow,type Status,fmtDate,quantityLabel,workDue,isInvoiced} from '@/lib/data';
import {groupWork,overallStatus,orderTitle} from '@/lib/order-groups';
import {isOrderSolicited} from '@/lib/order-solicitation';

const entryDateFormat=new Intl.DateTimeFormat('it-IT',{day:'2-digit',month:'2-digit',year:'numeric'});
export function EntryDate({date,time,orderNumber,label="Entrata commessa"}:{date:string;time?:string;orderNumber:number|string;label?:string}){
 const parsed=/^\d{4}-\d{2}-\d{2}$/.test(date)?new Date(date+'T12:00:00'):null;
 const valid=parsed&&Number.isFinite(parsed.getTime());
 return <div className="register-entry">
  <div className="register-entry-heading">
   <span>{label.toUpperCase()}</span>
   {valid?<time className="register-entry-date" dateTime={date}>{entryDateFormat.format(parsed!)}</time>:<strong className="register-entry-date">Non precisata</strong>}
  </div>
  <strong className="register-entry-number">N. {orderNumber}</strong>
  {time&&<small>Ore {time}</small>}
 </div>;
}
function DataCell({label,children}:{label:string;children:ReactNode}){return <div className="register-field"><dt>{label}</dt><dd>{children}</dd></div>;}
function OverviewRegisterView({deliveryModes,targetOrderId,filterKey,suppliers,renderActions,renderDelete,onTitleSave,all,visible,operators,selected,onSelect,onUpdate,onOpen,onToggleSolicited,orderNumbers,now}:{deliveryModes?:string[];targetOrderId?:string;filterKey:string;interactionVersion:string;suppliers:Supplier[];renderActions:(order:WorkRow['order'])=>ReactNode;renderDelete:(order:WorkRow['order'],workId:string)=>ReactNode;onTitleSave:SaveOrderTitle;all:WorkRow[];visible:WorkRow[];operators:Operator[];selected:string[];onSelect:(id:string,checked:boolean)=>void;onUpdate:(id:string,changes:Partial<Work>)=>void;onOpen:(row:WorkRow)=>void;onToggleSolicited:(orderId:string,solicited:boolean)=>void;orderNumbers:Map<string,number>;now:number}){
 const [expandedOrders,setExpandedOrders]=useState<Record<string,boolean>>({});
 const toggleOrder=(id:string)=>setExpandedOrders(current=>({...current,[id]:!current[id]}));
 const groups=useMemo(()=>groupWork(all,visible),[all,visible]);
 const {shown,footer}=useOrderWindow(groups,targetOrderId,filterKey);
 function record(r:WorkRow,parent?:WorkRow){
  const p=r.production,books=p?.category==='Libri',due=workDue(r,r.order),historical=!!r.operatorId&&!operators.some(o=>o.id===r.operatorId);
  const solicited=isOrderSolicited(r.order,now);
  return <article className={'register-work'+(solicited?' register-work-solicited':'')} key={r.id} aria-label={'Lavoro: '+r.description}>
   <div className="register-work-top"><div className="register-job"><div className="register-job-meta"><button type="button" className={'register-solicit'+(solicited?' register-solicit-active':'')} aria-label={solicited?'Rimuovi il sollecito dalla commessa '+r.order.number:'Sollecita commessa '+r.order.number} aria-pressed={solicited} title={solicited?'Commessa sollecitato':'Sollecita commessa'} onClick={()=>onToggleSolicited(r.order.id,!solicited)}><AlertTriangle size={16}/></button>{parent&&parent.order.id===r.order.id&&p?.entryTime&&<span>Ingresso ore {p.entryTime}</span>}{books&&<span>Libro {p?.bookNumber||''}</span>}{p?.urgent&&<strong className="register-urgent">Urgente</strong>}</div><button type="button" className="register-job-link" onClick={()=>onOpen(r)}><strong>{r.description}</strong><ArrowUpRight size={17}/></button>{p?.section&&<p>{p.section}</p>}</div>{renderDelete(r.order,r.id)}<label className="register-select"><input type="checkbox" aria-label={'Seleziona '+r.description} disabled={isInvoiced(r)} checked={selected.includes(r.id)} onChange={e=>onSelect(r.id,e.target.checked)}/><span>Seleziona</span></label></div>
   <dl className="register-data">
    <DataCell label="Copie / quantità"><QuantityEditor row={r} onUpdate={onUpdate}/></DataCell>
    <DataCell label="Operatore"><OperatorPicker work={r} operators={operators} label={'Operatori di '+r.description} onChange={patch=>onUpdate(r.id,patch)}/></DataCell>
    <DataCell label="Fornitore"><SupplierSelect suppliers={suppliers} label={'Fornitore di '+r.description} value={p?.supplier||''} onChange={supplier=>onUpdate(r.id,{production:{...bookProduction(r,r.order),category:p?.category||'Lavori',supplier}})}/></DataCell>
    <DataCell label="Processo"><ProcessSelect value={r.status} label={'Processo di '+r.description} onChange={status=>onUpdate(r.id,{status})}/></DataCell>
    <DataCell label="Consegna richiesta"><DueEditor row={r} onUpdate={onUpdate}/></DataCell>
    <DataCell label="DDT">{workDdtNumber(r,r.order)||'—'}</DataCell>
    <DataCell label="Terminato">{p?<label className="register-terminated"><input type="checkbox" aria-label={'Terminato: '+r.description} checked={p.terminated} onChange={e=>onUpdate(r.id,{production:{...p,terminated:e.target.checked}})}/>{p.terminated?'Sì':'No'}</label>:['Pronto','Consegnato'].includes(r.status)?'Sì':'No'}</DataCell>
    <DataCell label="Fatturato"><BillingMark rows={[r]} onUpdate={onUpdate}/></DataCell>
    <DataCell label="Modalità consegna"><DeliveryEditor options={deliveryModes} row={r} onUpdate={onUpdate}/></DataCell>
    {p?.exitTime&&<DataCell label="Orario uscita">{p.exitTime}</DataCell>}
    {r.order.executionDate&&(!parent||parent.order.executionDate!==r.order.executionDate)&&<DataCell label="Esecuzione">{fmtDate(r.order.executionDate)}</DataCell>}
   </dl>
   {(p?.comments||p?.additionalNotes||r.order.notes)&&<div className="register-notes">{p?.comments&&<p><strong>Commenti</strong>{p.comments}</p>}{p?.additionalNotes&&<p><strong>Annotazioni</strong>{p.additionalNotes}</p>}{r.order.notes&&r.order.notes!==r.notes&&<p><strong>Note commessa</strong>{r.order.notes}</p>}</div>}
  </article>;
 }
 return <div className="overview-register"><div className="register-toolbar"><span>{groups.length} commesse · {visible.length} lavorazioni</span></div>{shown.map(g=>{
 const status=overallStatus(g.rows),orders=[...new Map(g.visible.map(r=>[r.order.id,r.order])).values()];
 return <section id={'overview-order-'+g.key} tabIndex={-1} className={"register-group"+(g.rows.some(row=>isOrderSolicited(row.order,now))?" register-group-solicited":"")+(g.key===targetOrderId?" report-order-target":"")} key={g.key}>
 <button type="button" className="register-group-heading" onClick={()=>onOpen(g.visible[0])}><span className="register-company"><small>CLIENTE</small><strong>{g.client.name}</strong></span><ProcessBadge className="register-overall" status={status}/><span className="register-group-action">Dettagli commessa <ChevronRight size={18}/></span></button>
 {g.visible.length<g.rows.length&&<p className="register-filter-note">{g.visible.length} di {g.rows.length} lavorazioni corrispondono ai filtri. Lo stato generale considera l’intero commessa.</p>}
 {orders.map((order,index)=><div className="register-order" key={order.id}><div className="register-order-title">{(index===0||order.created!==orders[0].created)&&<EntryDate label={orderEntryLabel(order)} date={order.created} orderNumber={orderNumbers.get(order.id)||'—'}/>}<span className="register-count">Tot. Lavori <strong>{order.lines.length}</strong></span>{isOrderSolicited(order,now)&&<button type="button" className="register-order-alert" aria-label={"Rimuovi sollecito: "+order.number} title="Commessa sollecitato · premi per rimuovere il sollecito" aria-pressed={true} onClick={()=>onToggleSolicited(order.id,false)}><AlertTriangle size={18}/><span>Sollecitato</span></button>}<OrderTitleEditor order={order} onSave={onTitleSave} expanded={!!expandedOrders[order.id]} onToggle={()=>toggleOrder(order.id)} controls={"order-products-"+order.id}/></div><div className="register-order-actions">{renderActions(order)}<div className="register-order-billing"><span>Fatturato</span><BillingMark rows={g.rows.filter(row=>row.order.id===order.id)}/></div></div><div className="register-products" id={"order-products-"+order.id} hidden={!expandedOrders[order.id]}>{g.visible.filter(r=>r.order.id===order.id).map(r=>record(r,g.visible[0]))}</div></div>)}
 </section>;
 })}{footer}</div>;
}

export const OverviewRegister=memo(OverviewRegisterView);
