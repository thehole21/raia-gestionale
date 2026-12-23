import {cleanDocument} from './fic-documents';
import {documentDigest} from './fic-document-digest';
// Keep item/payment IDs when updating; the fiscal identity never comes from the browser.
export function editFingerprint(document:any) {
 return documentDigest({...cleanDocument(document),id:document.id,number:document.number,year:document.year,updated_at:document.updated_at,merged_in:document.merged_in,locked:document.locked,ei_status:document.ei_status});
}
export function editableDocument(input:any, original:any) {
 const doc=cleanDocument(input);
 for(const row of doc.items_list||[])if(row.vat)row.vat={id:row.vat.id};
 if(doc.type!==original.type)throw Error('Per cambiare tipo usa Trasforma in.');
 // Changing the client would leave existing commessa/DDT links pointing to another customer.
 if(doc.entity?.id!==original.entity?.id)throw Error('La modifica mantiene il cliente originale.');
 if(doc.date?.slice(0,4)!==original.date?.slice(0,4))throw Error('La modifica deve mantenere l’anno e la numerazione originali.');
 if(doc.numeration!==original.numeration)throw Error('La serie del documento deve rimanere invariata.');
 for(const field of ['items_list','payments_list']) {
  const allowed=new Set((original[field]||[]).map((row:any)=>row.id));
  if((doc[field]||[]).some((row:any)=>row.id!=null&&!allowed.has(row.id)))throw Error('Righe del documento non valide. Riapri la modifica.');
 }
 return {...doc,number:original.number};
}
// Check every submitted field before declaring a timed-out modification successful.
export function containsEdit(actual:any, expected:any):boolean {
 if(expected==null||expected==='')return actual==null||actual==='';
 if(Array.isArray(expected))return Array.isArray(actual)&&actual.length===expected.length&&expected.every((v,i)=>containsEdit(actual[i],v));
 if(typeof expected==='object')return actual!=null&&Object.entries(expected).every(([key,v])=>containsEdit(actual[key],v));
 if(typeof expected==='number')return typeof actual==='number'&&Math.abs(actual-expected)<0.000001;
 return actual===expected;
}
