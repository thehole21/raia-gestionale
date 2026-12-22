import {ChevronRight,ClipboardList,Copy,FileText,Hash,ListChecks,Plus,ReceiptText,Trash2,Truck} from 'lucide-react';
import type {ButtonHTMLAttributes} from 'react';

const tools={
 add:{icon:Plus,label:'Aggiungi lavorazione'},
 value:{icon:Hash,label:'Valore riservato'},
 ddt:{icon:Truck,label:'DDT · genera / apri'},
 quote:{icon:FileText,label:'Preventivo'},
 sheet:{icon:ClipboardList,label:'Scheda di lavoro'},
 repeat:{icon:Copy,label:'Ripeti commessa'},
 select:{icon:ListChecks,label:'Seleziona tutte le righe'},
 delete:{icon:Trash2,label:'Elimina commessa'},
 billed:{icon:ReceiptText,label:'Stato fatturazione'},
 details:{icon:ChevronRight,label:'Dettagli commessa'},
};

type Tool=keyof typeof tools;

export function OrderToolIcon({tool,size=16}:{tool:Tool;size?:number}){
 const Icon=tools[tool].icon;
 return <Icon size={size} aria-hidden="true"/>;
}

export function OrderToolButton({tool,compact=false,label,className='',...props}:ButtonHTMLAttributes<HTMLButtonElement>&{tool:Tool;compact?:boolean;label?:string}){
 const text=label||tools[tool].label;
 return <button type="button" className={className+(compact?' order-heading-icon':'')} data-order-tool={compact?tool:undefined} title={text} aria-label={text} {...props}>
  <OrderToolIcon tool={tool}/>{!compact&&text}
 </button>;
}

export function OrderToolsLegend({admin,value}:{admin:boolean;value:boolean}){
 const items:Tool[]=['add',...(value?['value' as const]:[]),'ddt',...(admin?['quote' as const]:[]),'sheet','repeat','select','delete','billed','details'];
 const compactLabels:Partial<Record<Tool,string>>={add:'Aggiungi',value:'Valore',ddt:'DDT',sheet:'Scheda',repeat:'Ripeti',select:'Seleziona tutto',delete:'Elimina',billed:'Fatturato',details:'Dettagli'};
 return <div className="order-tools-legend" aria-label="Legenda azioni commessa">
  <strong>Azioni</strong>{items.map(tool=><span key={tool} data-order-tool={tool} title={tools[tool].label}><OrderToolIcon tool={tool} size={14}/>{compactLabels[tool]||tools[tool].label}</span>)}
 </div>;
}
