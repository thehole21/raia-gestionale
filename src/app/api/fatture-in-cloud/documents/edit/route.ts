import {randomUUID} from 'node:crypto';

import {ddtContext} from '@/lib/fic-ddt-server';

import {admin,bearer,connection,ficGet,FicError,failure,sameOrigin,seal,unseal} from '@/lib/fic-server';

import {documentTypes,cleanDocument,validateDocument} from '@/lib/fic-documents';

import {applyPaymentTerms,reconcilePayments} from '@/lib/fic-payments';

import {ficValidationMessage} from '@/lib/fic-create-data';

import {documentDigest} from '@/lib/fic-document-digest';

import {editFingerprint,editableDocument,containsEdit} from '@/lib/fic-edit-data';

export const runtime='nodejs';export const maxDuration=60;

const json=(data:unknown)=>Response.json(data,{headers:{'Cache-Control':'no-store'}});

const api='https://api-v2.fattureincloud.it';

async function context(request:Request,id:number) {

 if(!Number.isSafeInteger(id)||id<1)throw new FicError('Documento non valido.');

 const ctx=await ddtContext(bearer(request)),c=await connection(ctx);

 if(!c?.row.company_id)throw new FicError('Collega Fatture in Cloud.',409);

 const document=(await ficGet(c.tokens.access_token,`/c/${c.row.company_id}/issued_documents/${id}?fieldset=detailed`)).data;

 if(!document||document.id!==id||!documentTypes[document.type])throw new FicError('Documento non disponibile.',404);

 if(document.type!=='delivery_note')await admin(bearer(request));

 return {ctx,c,document,company:c.row.company_id as number};

}

function writable(doc:any) {

 if(doc.locked)throw new FicError('Documento bloccato in Fatture in Cloud: sbloccalo prima di modificarlo.',409);

 if(doc.type==='invoice'&&doc.e_invoice&&doc.ei_status&&!['not_sent','missing','error','discarded'].includes(doc.ei_status))throw new FicError('Questa fattura elettronica risulta inviata o in elaborazione. Gestisci la rettifica su Fatture in Cloud.',409);

}

export async function GET(request:Request){try{

 const id=Number(new URL(request.url).searchParams.get('id')),{ctx,c,document,company}=await context(request,id);

 writable(document);

 const {data:pending,error}=await ctx.db.from('raia_fic_document_edits').select('id,status').eq('company_id',company).eq('remote_id',id).in('status',['saving','uncertain']).maybeSingle();

 if(error)throw new FicError('Archivio modifiche non disponibile.',503);

 const info=(await ficGet(c.tokens.access_token,`/c/${company}/issued_documents/info?type=${document.type}`)).data;

 return json({data:{...cleanDocument(document),number:document.number},info,pending:pending?.id,baseline:seal({user:ctx.userId,company,id,hash:editFingerprint(document),expires:Date.now()+3600000},'document-edit-base')});

}catch(e){return failure(e);}}

export async function POST(request:Request){try{

 sameOrigin(request);const body=await request.json();if(JSON.stringify(body).length>500000)throw new FicError('Documento troppo grande.');

 const {ctx,c,document,company}=await context(request,Number(body.id));

 const path=`/c/${company}/issued_documents/${document.id}`;

 if(body.action==='accept-current'){
  const base=unseal<any>(body.baseline,'document-edit-base');
  if(body.confirm!==true||base.user!==ctx.userId||base.company!==company||base.id!==document.id||base.expires<Date.now()||base.hash!==editFingerprint(document))throw new FicError('La versione corrente deve essere riletta prima di confermare.',409);
  const {data:op,error}=await ctx.db.from('raia_fic_document_edits').select('*').eq('id',body.operationId).eq('company_id',company).eq('remote_id',document.id).single();
  if(error||!op||!['saving','uncertain'].includes(op.status))throw new FicError('Operazione da rileggere.',409);
  if(Date.now()-Date.parse(op.created_at)<90000)throw new FicError('Attendi almeno 90 secondi dal tentativo prima di accettare la versione corrente.',409);
  const {error:reviewError}=await ctx.db.from('raia_fic_document_edits').update({status:'reviewed',resolved_by:ctx.userId,resolution_fingerprint:base.hash,updated_at:new Date().toISOString()}).eq('id',op.id).in('status',['saving','uncertain']);
  if(reviewError)throw new FicError('Verifica locale non salvata. Riprova.',503);
  return json({reviewed:true});
 }
 if(body.action==='verify'){

  const {data:op,error}=await ctx.db.from('raia_fic_document_edits').select('*').eq('id',body.operationId).eq('company_id',company).eq('remote_id',document.id).single();

  if(error||!op)throw new FicError('Modifica non disponibile.',404);

  if(op.status==='saved')return json({saved:true,data:document});

  if(Date.now()-Date.parse(op.created_at)<45000)throw new FicError('Il salvataggio potrebbe essere ancora in corso. Attendi qualche secondo e verifica di nuovo.',409);

  const saved=containsEdit(document,op.request_data),unchanged=editFingerprint(document)===op.original_fingerprint;

  if(!saved&&!unchanged)throw new FicError('Il documento è cambiato: confrontalo su Fatture in Cloud prima di procedere. Nessuna seconda modifica è stata inviata.',409);

  const {error:updateError}=await ctx.db.from('raia_fic_document_edits').update({status:saved?'saved':'failed',updated_at:new Date().toISOString()}).eq('id',op.id).in('status',['saving','uncertain']);

  if(updateError)throw new FicError('Esito letto, aggiornamento locale da ripetere.',503);

  return json({saved,unchanged,data:document});

 }

 if(body.action==='preview'){

  writable(document);

  const base=unseal<any>(body.baseline,'document-edit-base');

  if(base.user!==ctx.userId||base.company!==company||base.id!==document.id||base.expires<Date.now())throw new FicError('Riapri il documento per modificarlo.',409);

  if(base.hash!==editFingerprint(document))throw new FicError('Il documento è stato modificato nel frattempo. Riaprilo per vedere i dati aggiornati.',409);

  let doc:any;try{doc=editableDocument(applyPaymentTerms(body.document),document);validateDocument(doc);}catch(e){throw new FicError((e as Error).message);}

  const response=await fetch(api+path+'/totals',{method:'POST',headers:{Authorization:'Bearer '+c.tokens.access_token,'Content-Type':'application/json'},body:JSON.stringify({data:doc,options:{fix_payments:true}}),signal:AbortSignal.timeout(20000)});

  const totals=await response.json();if(!response.ok)throw new FicError(ficValidationMessage(totals),422);

  try{doc=reconcilePayments(doc,totals.data?.amount_due);}catch(e){throw new FicError((e as Error).message);}

  return json({data:doc,totals:totals.data,confirmation:seal({operation:randomUUID(),user:ctx.userId,company,id:document.id,base:base.hash,data:doc,hash:documentDigest(doc),expires:Date.now()+600000},'document-edit-confirm')});

 }

 if(body.action!=='save')throw new FicError('Richiesta non valida.');

 const confirmation=unseal<any>(body.confirmation,'document-edit-confirm');

 if(confirmation.user!==ctx.userId||confirmation.company!==company||confirmation.id!==document.id||confirmation.expires<Date.now()||confirmation.hash!==documentDigest(confirmation.data))throw new FicError('Ricalcola il documento prima di salvare.',409);

 const {data:previous,error:readError}=await ctx.db.from('raia_fic_document_edits').select('id,status').eq('id',confirmation.operation).maybeSingle();

 if(readError)throw new FicError('Archivio modifiche non disponibile.',503);

 if(previous?.status==='saved')return json({saved:true,data:document});

 if(previous)throw new FicError('Modifica già inviata: usa Verifica esito prima di riprovare.',409);

 writable(document);

 if(confirmation.base!==editFingerprint(document))throw new FicError('Il documento è cambiato nel frattempo. Riapri la modifica.',409);

 const {error:claimError}=await ctx.db.from('raia_fic_document_edits').insert({id:confirmation.operation,company_id:company,remote_id:document.id,actor_id:ctx.userId,original_fingerprint:confirmation.base,request_data:confirmation.data,status:'saving'});

 if(claimError)throw new FicError('Un’altra modifica è in corso o da verificare. Riapri il documento.',409);

 try{

  // Re-read after acquiring the database reservation; never resend a POST/create.

  const fresh=(await ficGet(c.tokens.access_token,path+'?fieldset=detailed')).data;

  if(editFingerprint(fresh)!==confirmation.base){await ctx.db.from('raia_fic_document_edits').update({status:'failed'}).eq('id',confirmation.operation);throw new FicError('Documento cambiato durante il salvataggio. Riaprilo.',409);}

  const response=await fetch(api+path,{method:'PUT',headers:{Authorization:'Bearer '+c.tokens.access_token,'Content-Type':'application/json'},body:JSON.stringify({data:confirmation.data,options:{fix_payments:true}}),signal:AbortSignal.timeout(20000)});

  const result=await response.json();

  if(!response.ok){if(response.status>=400&&response.status<500&&![408,409,429].includes(response.status)){await ctx.db.from('raia_fic_document_edits').update({status:'failed'}).eq('id',confirmation.operation);throw new FicError(ficValidationMessage(result),422);}throw Error('uncertain');}

  if(result.data?.id!==document.id)throw Error('uncertain');

  const {error}=await ctx.db.from('raia_fic_document_edits').update({status:'saved',updated_at:new Date().toISOString()}).eq('id',confirmation.operation);

  if(error)throw Error('uncertain');

  return json({saved:true,data:result.data});

 }catch(e){if(e instanceof FicError)throw e;await ctx.db.from('raia_fic_document_edits').update({status:'uncertain',updated_at:new Date().toISOString()}).eq('id',confirmation.operation).eq('status','saving');throw new FicError('Esito da verificare. Riapri il documento e premi Verifica esito: non inviare nuovamente le modifiche.',409);}

}catch(e){return failure(e);}}

