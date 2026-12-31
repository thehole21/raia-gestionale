import {createHash,randomBytes} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {ddtContext} from '@/lib/fic-ddt-server';
import {normalizedQuote} from '@/lib/book-estimate';

const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const hash=(code:string)=>createHash('sha256').update(code).digest('hex');
const denied=()=>reply({error:'Accesso scaduto o non valido.'},401);
const bad=()=>reply({error:'Verifica titoli, caratteristiche e lunghezza delle note (massimo 2000 caratteri).'},400);
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

// Fast per-instance throttle. Daily write quotas are enforced transactionally in Postgres.
const traffic=new Map<string,number>();
let minute=0;
function limited(key:string){
 const now=Math.floor(Date.now()/60000);
 if(minute!==now){traffic.clear();minute=now;}
 if(traffic.size>=10000&&!traffic.has(key))return true;
 const count=(traffic.get(key)||0)+1;
 traffic.set(key,count);
 return count>60;
}

async function isPdf(url:string){
 const res=await fetch(url,{headers:{Range:'bytes=0-4'},cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!res.ok||!res.body)return false;
 const reader=res.body.getReader();
 try{
  let head='';
  while(head.length<5){
   const {done,value}=await reader.read();
   if(done)return false;
   head+=new TextDecoder().decode(value.slice(0,5));
  }
  return head.startsWith('%PDF-');
 }finally{await reader.cancel();}
}
export async function POST(req:Request){
 try{
  if(!req.headers.get('content-type')?.startsWith('application/json')||req.headers.get('sec-fetch-site')==='cross-site')return denied();
  const code=req.headers.get('x-book-code');
  const token=req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if(!code&&!token)return denied();
  if(code&&!/^[\w-]{43}$/.test(code))return denied();
  if(code&&limited(hash(code)))return reply({error:'Troppe richieste. Attendi un minuto.'},429);
  if(!process.env.SUPABASE_SECRET_KEY)return reply({error:'Servizio preventivi da configurare sul server.'},503);
  const context=code?null:await ddtContext(token!);
  const db=context?.db??createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SECRET_KEY!,{auth:{persistSession:false,autoRefreshToken:false}});
  const staff=context?.userId??null;
  let cid='';
  if(code){
   const {data,error}=await db.from('raia_book_access').select('client_id').eq('key_hash',hash(code)).gt('expires_at',new Date().toISOString()).maybeSingle();
   if(error)throw error;
   if(!data)return denied();
   cid=data.client_id;
  }
  const raw=await req.text();
  if(raw.length>64000)return bad();
  const body=JSON.parse(raw);
  const {op,id}=body;
  if(staff)cid=body.client||'';
  const owner=staff?'staff:'+staff:'client:'+cid;
  if(op==='history'){
   const page=Number.isSafeInteger(body.page)&&body.page>=0?body.page:0;
   let q=db.from('raia_book_history').select('id,client_id,spec,favorite,state,created_at,assigned_to').eq('owner_key',owner).neq('state','uploading');
   if(body.favorites)q=q.eq('favorite',true);
   const {data,error}=await q.order('created_at',{ascending:false}).range(page*25,page*25+25);
   if(error)throw error;
   return reply({more:data.length>25,rows:data.slice(0,25).map(row=>({...row,client_id:staff?row.client_id:'',assigned_to:staff?row.assigned_to:'',spec:{...normalizedQuote(row.spec),pricing:row.spec.pricing}}))});
  }
  const grant=op==='issue'||op==='revoke';
  if(grant&&!staff)return denied();
  if(!grant&&(typeof id!=='string'||!uuid.test(id)))return bad();
  if(op==='favorite'&&typeof body.favorite==='boolean'){
   const {error}=await db.from('raia_book_history').update({favorite:body.favorite}).eq('id',id).eq('owner_key',owner).neq('state','uploading').select('id').single();
   return error?bad():reply({ok:true});
  }
  if(!cid||typeof cid!=='string'||(!grant&&!['save','start','finish'].includes(op)))return bad();
  const key=grant?randomBytes(32).toString('base64url'):code||'';
  let details;
  try{details=grant?null:normalizedQuote(body.spec,op==='save'?undefined:id);}catch{return bad();}
  const bucket=db.storage.from('raia-customer-files');
  const paths=details&&op!=='save'?[details,...details.additionalBooks!].flatMap(b=>[b.bookPath!,b.coverPath!]):[];
  if(op==='finish'||op==='start'){
   const {data:prior,error:readError}=await db.from('raia_book_history').select('created_at,state').eq('owner_key',owner).eq('id',id).maybeSingle();
   if(readError)throw readError;
   if(prior?.state==='ordered')return reply({state:'ordered'});
   if(prior&&Date.parse(prior.created_at)<Date.now()-7200000)return reply({error:'Sessione di caricamento scaduta. Riseleziona i PDF.'},409);
   if(op==='finish'&&prior?.state!=='uploading')return bad();
  }
  if(op==='finish'){
   const urls=await bucket.createSignedUrls(paths,60);
   if(urls.error||urls.data.length!==paths.length||!(await Promise.all(urls.data.map(x=>x.signedUrl&&isPdf(x.signedUrl)))).every(Boolean))
    return reply({error:'PDF mancanti o non validi. Controlla i file e riprova.'},400);
  }
  const {data:state,error}=await db.rpc('raia_book_write',{op,rid:grant?null:id,cid,staff,agent:staff?body.agent||'':'',details,credential:hash(key)});
  if(error){
   if(error.message==='DENIED')return denied();
   if(error.message==='DAILY_LIMIT')return reply({error:'Limite giornaliero raggiunto. Contatta RAIA.'},429);
   if(error.message==='NO_CLIENT'||error.message==='NO_AGENT')return reply({error:'Cliente o operatore non disponibile.'},400);
   throw error;
  }
  if(grant)return reply({code:op==='issue'?key:''});
  if(op==='start'&&state==='uploading'){
   const uploads=await Promise.all(paths.map(async path=>{
    const {data,error}=await bucket.createSignedUploadUrl(path,{upsert:false});
    if(error)throw error;
    return {path,token:data.token};
   }));
   return reply({uploads,state});
  }
  return reply({state});
 }catch(e){
  if(e&&typeof e==='object'&&'status' in e&&[401,403].includes(Number(e.status)))return denied();
  return reply({error:'Operazione non completata. Riprova senza modificare i dati.'},503);
 }
}
