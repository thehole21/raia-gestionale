import {admin,bearer,connection,failure,FicError} from '@/lib/fic-server';
import {listFicProducts} from '@/lib/fic-products';
export const runtime='nodejs';
export async function GET(request:Request){
 try{
  const ctx=await admin(bearer(request));
  const connected=await connection(ctx);
  if(!connected?.row.company_id)throw new FicError('Collega Fatture in Cloud da Impostazioni.');
  const params=new URL(request.url).searchParams;
  const page=Number(params.get('page')||1);
  if(!Number.isSafeInteger(page)||page<1||page>10000)throw new FicError('Pagina non valida.');
  const result=await listFicProducts(connected.tokens.access_token,connected.row.company_id,page,params.get('search')||'');
  return Response.json({data:result.data,last_page:result.last_page},{headers:{'Cache-Control':'no-store'}});
 }catch(error){return failure(error);}
}
