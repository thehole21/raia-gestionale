'use client';

import {useState} from 'react';

import {Plus,Pencil,Trash2,RotateCcw,Search} from 'lucide-react';

import {type Store} from '@/lib/data';

import {suppliersOf,saveSupplier,sortSuppliers,supplierAppearance,supplierColorGroups,supplierKey,type Supplier} from '@/lib/suppliers';

export function Suppliers({store,onChange,disabled,annualKeys}:{store:Store;annualKeys?:Set<string>|null;onChange:(fn:(s:Store)=>Store)=>void;disabled:boolean}){

 const [query,setQuery]=useState(''),[removed,setRemoved]=useState(false),[editing,setEditing]=useState<Supplier|null>(null),[original,setOriginal]=useState<Supplier|null>(null),[deleting,setDeleting]=useState<Supplier|null>(null),[error,setError]=useState('');

 const [colorMode,setColorMode]=useState<'group'|'new'>('group');

 const list=suppliersOf(store),shown=sortSuppliers(list.filter(s=>(!annualKeys||annualKeys.has(supplierKey(s.name)))&&s.active!==removed&&[s.name,s.email,s.phone].join(' ').toLocaleLowerCase('it').includes(query.toLocaleLowerCase('it'))));

 const colorGroups=supplierColorGroups(list);

 const groups=[...new Set(shown.map(s=>supplierAppearance(s).group))].map(color=>({appearance:supplierAppearance(shown.find(s=>supplierAppearance(s).group===color)!),items:shown.filter(s=>supplierAppearance(s).group===color)}));

 function persist(value:Supplier){

  try{if(original&&JSON.stringify(list.find(s=>s.id===original.id))!==JSON.stringify(original))throw new Error('Il fornitore è cambiato. Riapri la scheda per aggiornare i dati.');saveSupplier(store,value);onChange(s=>saveSupplier(s,value));setEditing(null);setDeleting(null);setOriginal(null);setError('');}catch(e){setError(e instanceof Error?e.message:'Salvataggio non riuscito.');}

 }

 return <><div className="eyebrow">ANAGRAFICHE</div><div className="titlebar"><div><h1>Fornitori</h1><p>Gestisci i fornitori selezionabili nelle lavorazioni.</p></div><button className="btn btn-primary" disabled={disabled} onClick={()=>{setError('');setOriginal(null);setColorMode('group');setEditing({id:'',name:'',email:'',phone:'',notes:'',active:true,color:'#777e87'});}}><Plus size={17}/> Nuovo fornitore</button></div><div className="section-filter"><div className="search-field"><Search size={17}/><input name="supplier-search-query" type="search" autoComplete="off" autoCapitalize="none" spellCheck={false} data-lpignore="true" data-1p-ignore="true" aria-label="Cerca fornitore" placeholder="Cerca un fornitore…" value={query} onChange={e=>setQuery(e.target.value)}/></div><button className="btn btn-plain" onClick={()=>setRemoved(v=>!v)}>{removed?'Mostra attivi':'Mostra rimossi'}</button></div><div className="supplier-groups">{groups.map(({appearance,items})=><section className="supplier-group" key={appearance.group}><h2 className="supplier-group-title"><i style={{background:appearance.background}}/>{appearance.groupLabel}<small>{items.length}</small></h2><div className="supplier-list">{items.map(s=><article className="supplier-card" style={{borderLeft:`4px solid ${appearance.background}`}} key={s.id}><div className="supplier-card-info"><strong className="supplier-name-color" title={s.name} style={{background:appearance.background,color:appearance.foreground}}>{s.name}</strong><span title={s.email||s.phone||s.notes}>{s.email||s.phone||s.notes||'Nessun recapito'}</span></div><div className="supplier-actions"><button className="icon-btn" disabled={disabled} aria-label={'Modifica fornitore '+s.name} onClick={()=>{setError('');setOriginal(s);setColorMode('group');setEditing({...s,color:supplierAppearance(s).background});}}><Pencil size={16}/></button><button className="icon-btn" disabled={disabled} aria-label={(s.active?'Rimuovi':'Ripristina')+' fornitore '+s.name} onClick={()=>{setError('');setOriginal(s);setDeleting(s);}}>{s.active?<Trash2 size={16}/>:<RotateCcw size={16}/>}</button></div></article>)}</div></section>)}</div>{!shown.length&&<p className="helper-text">Nessun fornitore trovato.</p>}

 {editing&&<div className="supplier-overlay"><section className="supplier-dialog workspace-card" role="dialog" aria-modal="true" aria-labelledby="supplier-title"><h2 id="supplier-title">{editing.id?'Modifica fornitore':'Nuovo fornitore'}</h2><form onSubmit={e=>{e.preventDefault();persist(editing);}}><div className="grid-form">{(['name','email','phone','notes'] as const).map((key,i)=><label className="form-field" key={key}>{['Nome fornitore *','Email fornitore','Telefono fornitore','Note fornitore'][i]}<input autoFocus={key==='name'} required={key==='name'} maxLength={key==='notes'?500:200} type={key==='email'?'email':'text'} value={editing[key]} onChange={e=>setEditing({...editing,[key]:e.target.value})}/></label>)}</div><fieldset className="supplier-color-editor"><legend>Gruppo colore</legend><div className="supplier-color-mode"><button type="button" className="btn btn-small" aria-pressed={colorMode==='group'} onClick={()=>setColorMode('group')}>Aggiungi a gruppo</button><button type="button" className="btn btn-small" aria-pressed={colorMode==='new'} onClick={()=>setColorMode('new')}>Nuovo colore</button></div>{colorMode==='group'?<label className="form-field">Scegli il gruppo<div className="supplier-group-select"><i style={{background:editing.color}}/><select value={editing.color} onChange={e=>setEditing({...editing,color:e.target.value})}>{[...colorGroups,...(colorGroups.some(g=>g.background===editing.color)?[]:[supplierAppearance(editing)])].map(g=><option key={g.group} value={g.background}>{g.groupLabel} · {g.background.toUpperCase()}</option>)}</select></div></label>:<label className="form-field">Scegli il nuovo colore<input type="color" value={editing.color||'#777e87'} onChange={e=>setEditing({...editing,color:e.target.value})}/></label>}<span className="supplier-color-preview" style={{background:supplierAppearance(editing).background,color:supplierAppearance(editing).foreground}}>{editing.name||'Anteprima fornitore'}</span></fieldset>{error&&<p role="alert">{error}</p>}<div className="portal-actions"><button type="button" className="btn btn-plain" onClick={()=>setEditing(null)}>Annulla</button><button disabled={disabled} className="btn btn-primary" type="submit">Salva fornitore</button></div></form></section></div>}

 {deleting&&<div className="supplier-overlay"><section className="supplier-dialog workspace-card" role="alertdialog" aria-modal="true" aria-labelledby="supplier-delete-title"><h2 id="supplier-delete-title">{deleting.active?'Rimuovere':'Ripristinare'} {deleting.name}?</h2><p>{deleting.active?'Non sarà più selezionabile nei nuovi lavori. I lavori esistenti conserveranno il riferimento.':'Tornerà selezionabile nelle lavorazioni.'}</p>{error&&<p role="alert">{error}</p>}<div className="portal-actions"><button className="btn btn-plain" onClick={()=>setDeleting(null)}>Annulla</button><button className="btn btn-primary" disabled={disabled} onClick={()=>persist({...deleting,active:!deleting.active})}>Conferma {deleting.active?'rimozione':'ripristino'}</button></div></section></div>}</>;

}

