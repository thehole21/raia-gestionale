'use client';
import type {Work,Store} from '@/lib/data';
import {technicalTypes,technicalTypeForWork,type TechnicalConfiguration} from '@/lib/technical-fields';
export function TechnicalFields({work,onChange,store}:{store:TechnicalConfiguration;work:Partial<Work>;onChange:(patch:Partial<Work>)=>void}){
 const types=technicalTypes(store),selected=technicalTypeForWork(store,work),value=work.technicalTypeId||selected?.id||'';
 return <section className="technical-fields"><div className="technical-work-heading"><h3>Caratteristiche tecniche</h3><label className="form-field">Tipologia di lavoro<select value={value} onChange={e=>onChange({technicalTypeId:e.target.value})}><option value="">Scegli tipologia…</option>{value&&!types.some(type=>type.id===value)&&<option value={value}>Tipologia non disponibile</option>}{types.filter(type=>type.active!==false||type.id===value).map(type=><option key={type.id} value={type.id}>{type.name}{type.active===false?' (archiviata)':''}</option>)}</select></label></div>{selected?<div className="grid-form">{selected.fields.filter(f=>f.enabled).map(({key,label})=><label className="form-field" key={key}>{label}<input maxLength={2000} value={work.technical?.[key]||''} onChange={e=>onChange({technical:{...work.technical,[key]:e.target.value}})}/></label>)}</div>:<p className="helper-text">Scegli la tipologia per compilare le caratteristiche del lavoro.</p>}</section>;
}
export function WorkNotes({work,onChange}:{work:Partial<Work>;onChange:(patch:Partial<Work>)=>void}){
 return <section className="work-notes-columns"><label className="form-field">Note lavorazione<textarea className="work-notes-editor" rows={10} value={work.notes||''} onChange={e=>onChange({notes:e.target.value})}/></label><label className="form-field">Note lavorazione · seconda colonna<textarea className="work-notes-editor" rows={10} value={work.notesRight||''} onChange={e=>onChange({notesRight:e.target.value})}/></label></section>;
}
