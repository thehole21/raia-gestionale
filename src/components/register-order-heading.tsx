import type {ReactNode} from 'react';
import type {WorkRow} from '@/lib/data';
import {overallStatus} from '@/lib/order-groups';
import {BillingMark} from './billing-mark';
import {OrderToolButton} from './order-tool-icons';
import {ProcessBadge} from './process-controls';

export function RegisterOrderHeading({client,rows,actions,onOpen,books=false}:{
 client:string;rows:WorkRow[];actions:ReactNode;onOpen:()=>void;books?:boolean;
}){
 return <div className="register-group-heading register-heading-tools">
  <button type="button" className="register-company register-client-open" onClick={onOpen} aria-label={'Apri dettagli commessa di '+client}>
   <small>{books?'CLIENTE · LIBRI':'CLIENTE'}</small><strong>{client}</strong>
  </button>
  <ProcessBadge className="register-overall" status={overallStatus(rows)}/>
  <div className="register-heading-actions" role="group" aria-label="Azioni commessa">
   {actions}<BillingMark rows={rows} compact/>
  </div>
  <OrderToolButton tool="details" compact className="register-heading-open" onClick={onOpen}/>
 </div>;
}
