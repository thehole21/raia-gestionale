import type {Store} from './data';
export const technicalLabels={format:'Formato finito',openFormat:'Formato aperto',material:'Carta / materiale',weight:'Grammatura / spessore',pages:'Pagine / facciate',colors:'Colori / stampa',binding:'Rilegatura',finishing:'Finiture / plastificazione',dimensions:'Dimensioni / sviluppo',files:'File / revisione',packaging:'Imballaggio',instructions:'Altre caratteristiche tecniche'};
export type TechnicalField={key:string;label:string;enabled:boolean;printable?:boolean};
export const technicalFields=(store:Pick<Store,'technicalFields'>):TechnicalField[]=>store.technicalFields??Object.entries(technicalLabels).map(([key,label])=>({key,label,enabled:true}));

export type TechnicalWorkType={id:string;name:string;active?:boolean;fields:TechnicalField[]};
export type TechnicalConfiguration=Pick<Store,'technicalFields'|'technicalTypes'>;
export const legacyTechnicalType='general';
export function technicalTypes(store:TechnicalConfiguration):TechnicalWorkType[]{
 if(store.technicalTypes)return store.technicalTypes;
 const preset=(id:string,name:string,keys:(keyof typeof technicalLabels)[]):TechnicalWorkType=>({id,name,fields:keys.map(key=>({key:id+'_'+key,label:technicalLabels[key],enabled:true,printable:true}))});
 return [preset('window_graphics','Vetrofania',['dimensions','material','colors','finishing','instructions']),
  preset('signs','Insegne',['dimensions','material','weight','colors','finishing','instructions']),
  preset('books','Libri',['format','openFormat','material','weight','pages','colors','binding','finishing']),
  {id:legacyTechnicalType,name:'Generale',fields:technicalFields(store)}];
}
export function technicalTypeForWork(store:TechnicalConfiguration,work:{technicalTypeId?:string;technical?:Record<string,string>}):TechnicalWorkType|undefined{
 const key=work.technicalTypeId||(Object.values(work.technical||{}).some(value=>value.trim())?legacyTechnicalType:'');
 return technicalTypes(store).find(type=>type.id===key);
}
export const workTechnicalFields=(store:TechnicalConfiguration,work:{technicalTypeId?:string;technical?:Record<string,string>}):TechnicalField[]=>technicalTypeForWork(store,work)?.fields||[];
