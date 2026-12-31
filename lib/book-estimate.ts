import type {BookItem,BookSpec} from './book-spec';
import {bookPrice,PRICE_VERSION} from './book-pricing';

function field(value:unknown,max:number){
 if(typeof value!=='string'||value.length>max||value.includes('\0'))throw Error('INVALID');
 return value.trim();
}
export function normalizedQuote(raw:BookSpec,id?:string):BookSpec {
 const extra=raw.additionalBooks??[];
 if(!Array.isArray(extra)||extra.length>9)throw Error('INVALID');
 function item(b:BookItem,index:number):BookItem {
  const title=field(b.title,160);
  if(!title)throw Error('TITLE');
  const path='books/'+id+'/'+index;
  return {title,format:b.format,print:b.print,paper:b.paper,paperWeight:b.paperWeight,pages:b.pages,
   cover:b.cover,flaps:b.flaps,copies:b.copies,colorPages:b.colorPages,colorLocations:field(b.colorLocations,500),
   notes:field(b.notes,2000),...(id?{bookPath:path+'-book.pdf',coverPath:path+'-cover.pdf'}:{})};
 }
 const spec:BookSpec={...item(raw,0),additionalBooks:extra.map((b,i)=>item(b,i+1)),orderKind:raw.orderKind||'standard',shipments:raw.shipments??0,pricingVersion:PRICE_VERSION};
 const {price}=bookPrice(spec);
 if(!price)throw Error('INVALID');
 return {...spec,pricing:price};
}
