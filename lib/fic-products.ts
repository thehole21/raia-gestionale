import {ficGet,FicError} from './fic-server';
import type {FicProduct} from './fic-product-fields';

const fields='id,code,name,description,measure,category,net_price,gross_price,default_vat';
const normalize=(value:unknown)=>typeof value==='string'?value.trim().toLowerCase():'';
const validId=(id:unknown):id is number=>typeof id==='number'&&Number.isSafeInteger(id)&&id>0;

export async function listFicProducts(token:string,company:number,page:number,query:string){
 const words=query.slice(0,120).match(/[\p{L}\p{N}]+/gu)||[];
 const filter=words.map(word=>`(code contains '${word}' or name contains '${word}')`).join(' and ');
 return ficGet(token,`/c/${company}/products?fields=${fields}&per_page=30&page=${page}&sort=name${filter?'&q='+encodeURIComponent(filter):''}`);
}

// The official join decides which rows and quantities are included. Restore missing
// descriptive fields only, first from the original documents, then from the catalog.
export async function fillFicProductRows(token:string,company:number,document:any,sources:any[]=[]){
 const originalRows=sources.flatMap(source=>source.items_list||[]);
 const lookups=new Map<string,Promise<FicProduct|undefined>>();
 const warnings=new Set<string>();
 const fillRow=async(row:any)=>{
  const code=normalize(row.code||row.name);
  const candidates=originalRows.filter(item=>validId(row.product_id)
   ?item.product_id===row.product_id
   :code&&normalize(item.code||item.name)===code);
  const recovered={...row};
  const copyText=(key:string,value:unknown)=>{
   if(typeof value==='string'&&value.trim()&&(!normalize(recovered[key])||(key==='name'&&normalize(recovered[key])===code)))recovered[key]=value;
  };
  const ids=[...new Set(candidates.map(item=>item.product_id).filter(validId))];
  for(const key of ['code','name','description','measure','category']){
   const values=[...new Set(candidates.map(item=>item[key]).filter(value=>normalize(value)))];
   if(ids.length<=1&&values.length===1)copyText(key,values[0]);
  }
  const productId=validId(row.product_id)?row.product_id:ids.length===1?ids[0]:undefined;
  if(productId)recovered.product_id=productId;
  if(ids.length>1){warnings.add('Più prodotti condividono il riferimento '+(row.code||row.name)+'. Controlla la riga prima di salvare.');return recovered;}
  const lookupCode=String(recovered.code||row.name||'').trim();
  if((productId||recovered.code||/^[A-Z0-9][A-Z0-9._/-]{1,14}$/.test(lookupCode))&&(!normalize(recovered.description)||!normalize(recovered.name)||normalize(recovered.name)===normalize(recovered.code))){
   // Restrict exact filters to ordinary product-code characters.
   const safeCode=/^[\p{L}\p{N}._ /-]{1,80}$/u.test(lookupCode);
   const lookupKey=productId?'id:'+productId:safeCode?'code:'+normalize(lookupCode):'';
   if(lookupKey){
    if(!lookups.has(lookupKey)&&lookups.size>=15){
     warnings.add('Alcuni prodotti richiedono una verifica manuale nel catalogo.');
     return recovered;
    }
    if(!lookups.has(lookupKey))lookups.set(lookupKey,(async()=>{
     try{
      if(productId)return (await ficGet(token,`/c/${company}/products/${productId}?fields=${fields}`)).data;
      const filter=encodeURIComponent(`code = '${lookupCode}'`);
      const result=await ficGet(token,`/c/${company}/products?per_page=2&fields=${fields}&q=${filter}`);
      const matches=(result.data||[]).filter((product:FicProduct)=>normalize(product.code)===normalize(lookupCode));
      return matches.length===1&&Number(result.total??matches.length)===1?matches[0]:undefined;
     }catch(error){
      warnings.add(error instanceof FicError&&error.status===429?'Limite API raggiunto durante il recupero dei prodotti.':'Alcuni dati prodotto non sono disponibili. Verifica il catalogo o ricollega Fatture in Cloud da Impostazioni.');
      return undefined;
     }
    })());
    const product=await lookups.get(lookupKey);
    if(product&&validId(product.id)){
     recovered.product_id=product.id;
     for(const key of ['code','name','description','measure','category'] as const)copyText(key,product[key]);
    }else if(!normalize(recovered.description)&&(!normalize(recovered.name)||normalize(recovered.name)===normalize(lookupCode))&&(productId||recovered.code)){
     warnings.add(`Completa i dati del prodotto ${lookupCode||productId}: nel catalogo non è stato trovato un riferimento univoco.`);
    }
   }
  }
  return recovered;
 };
 const rows=document.items_list||[],items=[];
 for(let offset=0;offset<rows.length;offset+=5){
  items.push(...await Promise.all(rows.slice(offset,offset+5).map(fillRow)));
 }
 return {data:{...document,items_list:items},warnings:[...warnings]};
}
