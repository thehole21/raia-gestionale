import {documentPeriodQuery,documentYearQuery} from '@/lib/calendar-year';
import {ddtContext} from '@/lib/fic-ddt-server';
import {bearer,connection,failure,FicError,sameOrigin,ficGet} from '@/lib/fic-server';
import {inspectDdt,trackedDdts} from '@/lib/fic-ddt-management';
import {ddtInvoiceLink} from '@/lib/fic-ddt-status';
import {ddtItemsPreview} from '@/lib/fic-ddt-preview';
export const runtime='nodejs';export const maxDuration=60;
const json=(data:unknown)=>Response.json(data,{headers:{'Cache-Control':'no-store'}});
async function context(request:Request){const ctx=await ddtContext(bearer(request)),c=await connection(ctx);if(!c?.row.company_id)throw new FicError('Un amministratore deve collegare Fatture in Cloud.',409);return {ctx,c};}
export async function GET(request:Request){try{
 const {c}=await context(request),q=new URL(request.url).searchParams,page=Number(q.get('page')||1);
 if(!Number.isSafeInteger(page)||page<1||page>100000)throw new FicError('Pagina non valida.');
 const words=(q.get('search')||'').slice(0,120).match(/[\p{L}\p{N}]+/gu)||[];
 const year=q.get('year'),month=q.get('month'),period=documentPeriodQuery(year,month);
 if((year||month)&&!period)throw new FicError('Anno o mese non valido.');
 if(q.get('mode')==='months'){if(!year||month)throw new FicError('Seleziona un anno valido.');return json(await ficGet(c.tokens.access_token,`/c/${c.row.company_id}/issued_documents?type=delivery_note&page=${page}&per_page=100&fields=id,date&sort=-date&q=${encodeURIComponent(period)}`));}
 const searchFilter=words.map(w=>`(entity.name contains '${w}' or any_subject contains '${w}'${/^\d+$/.test(w)?' or number = '+Number(w):''})`).join(' and ');
 const filter=[period,searchFilter].filter(Boolean).join(' and ');
 const result=await ficGet(c.tokens.access_token,`/c/${c.row.company_id}/issued_documents?type=delivery_note&per_page=25&page=${page}&fieldset=detailed&sort=-date,-number${filter?'&q='+encodeURIComponent(filter):''}`);
 // Return the list immediately; invoice details are resolved separately.
 const documents=(result.data||[]).map((d:any)=>{const link=ddtInvoiceLink(d);return {id:d.id,number:String(d.number)+(d.numeration||''),client:d.entity?.name||'',clientId:d.entity?.id||0,subject:d.visible_subject||d.subject||'',date:d.date,state:link.state==='linked'?'unknown':link.state,invoiceId:link.id||null,invoiceNumber:'',itemsPreview:ddtItemsPreview(d.items_list)};});
 return json({documents,next:result.current_page<result.last_page?page+1:0,total:result.total});
 }catch(e){return failure(e);}}
export async function POST(request:Request){try{
 sameOrigin(request);const {ctx,c}=await context(request),body=await request.json();
 if(body.action==='preview'){
  if(!Number.isSafeInteger(body.id)||body.id<1)throw new FicError('DDT non valido.');
  const document=(await ficGet(c.tokens.access_token,'/c/'+c.row.company_id+'/issued_documents/'+body.id+'?fields=id,type,items_list')).data;
  if(document?.id!==body.id||document.type!=='delivery_note')throw new FicError('DDT non disponibile.',404);
  const itemsPreview=ddtItemsPreview(document.items_list);
  if(!itemsPreview)throw new FicError('Righe del DDT non disponibili.',502);
  return json({itemsPreview});
 }
 if(body.action==='verify-invoices'){
  if(!Array.isArray(body.ids)||body.ids.length>25||body.ids.some((id:unknown)=>!Number.isSafeInteger(id)||Number(id)<1))throw new FicError('Documenti non validi.');
  const ids=[...new Set<number>(body.ids)],invoices:{id:number;state:string;number:string;url?:string}[]=[];
  for(let i=0;i<ids.length;i+=3){invoices.push(...await Promise.all(ids.slice(i,i+3).map(async id=>{try{const invoice=(await ficGet(c.tokens.access_token,`/c/${c.row.company_id}/issued_documents/${id}?fields=id,type,number,numeration,url`)).data;return {id,state:invoice?.type==='invoice'?'billed':'unknown',number:invoice?.type==='invoice'?String(invoice.number)+(invoice.numeration||''):'',url:invoice?.type==='invoice'&&typeof invoice.url==='string'&&invoice.url.startsWith('https://')?invoice.url:undefined};}catch{return {id,state:'unknown',number:''};}})));}
  return json({invoices});
 }
 if(body.action==='sync'){
  const after=Number(body.after||0);if(!Number.isSafeInteger(after)||after<0)throw new FicError('Pagina non valida.');
  const rows=await trackedDdts(ctx,c.row.company_id,after,6);let removed=0;
  // At most three simultaneous reads, and bounded work per request. Never block navigation.
  for(let i=0;i<rows.length;i+=3){const results=await Promise.allSettled(rows.slice(i,i+3).map(d=>inspectDdt(ctx,c.tokens.access_token,c.row.company_id,d.remote_id)));for(const r of results){if(r.status==='rejected')throw r.reason;if(r.value.removed)removed++;}}
  return json({removed,next:rows.length===6?rows.at(-1)!.remote_id:0});
 }
 if(!['open','delete'].includes(body.action)||!Number.isSafeInteger(body.id)||body.id<1)throw new FicError('Richiesta non valida.');
 if(body.action==='delete'&&body.confirm!==true)throw new FicError('Conferma la cancellazione.');
 return json(await inspectDdt(ctx,c.tokens.access_token,c.row.company_id,body.id,body.action==='delete'));
 }catch(e){return failure(e);}}
