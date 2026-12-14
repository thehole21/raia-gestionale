import {orderEntryLabel} from './order-entry-label';
import type {Order,Store,Work} from './data';
import {fmtDate,quantityLabel,workDue} from './data';
import {operatorIds} from './assignments';
import {workTechnicalFields,technicalTypeForWork} from './technical-fields';
import {orderRegistrationNumbers} from './order-groups';
const clean=(s:unknown)=>String(s??'').replace(/[–—‑]/g,'-').replace(/[“”]/g,'"').replace(/[’‘]/g,"'").replace(/…/g,'...').replace(/\t/g,'  ');
export async function buildWorkSheetPdf(order:Order,store:Store,code:string,logoBytes?:Uint8Array,monogramBytes?:Uint8Array,rotateBack=true):Promise<Blob>{
 const serial=orderRegistrationNumbers(store.orders).get(order.id);
 if(!serial)throw new Error('Numero commessa in assegnazione. Attendi il salvataggio prima di stampare.');
 code=String(serial);
 const {jsPDF}=await import('jspdf');
 const doc=new jsPDF({orientation:'landscape',unit:'mm',format:[440,330],compress:true});
 // Preserve the existing artwork proportions, centered on a 440 × 330 mm sheet.
 // Matrix translation uses PDF points and bottom-left coordinates.
 function beginFace(page:number){
  const scale=440/420,margin=(330-297*scale)/2,pt=72/25.4;
  const ty=(330-margin-330*scale)*pt,flipped=rotateBack&&page%2===0;
  doc.saveGraphicsState();
  doc.setCurrentTransformationMatrix(flipped?doc.Matrix(-scale,0,0,-scale,440*pt,330*pt-ty):doc.Matrix(scale,0,0,scale,0,ty));
 }
 const endFace=()=>doc.restoreGraphicsState();
 const logo=logoBytes||new Uint8Array(await (await fetch('/images/raia-logo-transparent.png')).arrayBuffer());
 const monogram=monogramBytes||new Uint8Array(await (await fetch('/images/raia-monogram-transparent.png')).arrayBuffer());
 const client=[...(store.clientHistory||[]),...store.clients].reverse().find(c=>c.id===order.clientId),roster=[...store.operators,...(store.operatorHistory||[])];
 const assigned=(w:Work)=>operatorIds(w).map(id=>roster.find(o=>o.id===id)?.name||'Non disponibile').join(', ');
 const ink='#28282c',wine='#812c46',muted='#79767a',line='#a8a8a8';
 function font(size:number,bold=false,color=ink){doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(size);doc.setTextColor(color);}
 function text(value:unknown,x:number,y:number,size=10,bold=false,color=ink){font(size,bold,color);doc.text(clean(value),x,y);}
 function wrap(value:unknown,width:number,size=10){font(size);return doc.splitTextToSize(clean(value),width) as string[];}
 function grid(gx:number,gy:number,width:number,height:number){doc.setDrawColor('#b0b0b0');doc.setLineWidth(.22);for(let xx=0;xx<=width;xx+=8)doc.line(gx+xx,gy,gx+xx,gy+height);for(let yy=0;yy<=height;yy+=8)doc.line(gx,gy+yy,gx+width,gy+yy);doc.rect(gx,gy,width,height);}
 function frame(){for(const px of [7,217]){doc.setDrawColor(line);doc.setLineWidth(.3);doc.roundedRect(px,7,196,276,2,2);doc.setDrawColor(wine);doc.setLineWidth(1);doc.line(px+7,7,px+39,7);}doc.setLineWidth(.2);}

 beginFace(1);frame();
 // Outer face: back on the left, front cover on the right.
 doc.addImage(logo,'PNG',267,17,100.8,50.16,undefined,'FAST');
 function right(value:unknown,yy:number,size:number,bold=false,color=ink){font(size,bold,color);doc.text(clean(value),394,yy,{align:'right'});}
 right('COMMESSA · '+fmtDate(order.created),80,12,true,wine);
 const details=[client?.phone&&'Tel. '+client.phone,client?.email, [client?.address,client?.postalCode,client?.city,client?.province].filter(Boolean).join(' '),client?.vat&&'P. IVA '+client.vat,client?.taxCode&&'C.F. '+client.taxCode,client?.pec&&'PEC '+client.pec].filter(Boolean);
 let cy=89;for(const d of details){for(const l of wrap(d,162,10)){right(l,cy,10);cy+=4.5;}}
 cy=Math.max(124,cy+10);right('CLIENTE',cy,10,true,wine);cy+=10;
 for(const l of wrap(client?.name||'Cliente non indicato',162,23)){right(l,cy,23,true);cy+=9;}
 cy=Math.max(173,cy+13);font(11,true,wine);doc.text('PROGETTO',315,cy,{align:'center'});cy+=12;
 let titleSize=25;
 const titleTop=cy;
 while(titleSize>14&&titleTop+(wrap(order.title||order.number,166,titleSize).length-1)*titleSize*.4>211)titleSize--;
 const titleLines=wrap(order.title||order.number,166,titleSize);
 if(titleTop+(titleLines.length-1)*titleSize*.4>211)throw new Error('Titolo o anagrafica troppo lunghi per la copertina: abbreviali prima di stampare la scheda.');
 for(const l of titleLines){font(titleSize,true);doc.text(l,315,cy,{align:'center'});cy+=titleSize*.4;}
 const deliveryDates=[...new Set(order.lines.map(w=>workDue(w,order)).filter(Boolean))].sort();
 if(!order.lines.length&&order.due)deliveryDates.push(order.due);
 const deliveryTop=cy-2;
 const dateLines=wrap(deliveryDates.map(fmtDate).join(' / '),120,11);
 if(dateLines.length>2)throw new Error('Troppe date di consegna per la copertina: suddividi la commessa prima di stampare.');
 doc.setDrawColor(line);doc.setLineWidth(.3);
 doc.rect(232,deliveryTop,166,28);doc.line(232,deliveryTop+12,398,deliveryTop+12);doc.line(277,deliveryTop,277,deliveryTop+28);
 text('DATA DI CONSEGNA',235,deliveryTop+5,8,true,wine);
 dateLines.forEach((value,i)=>text(value,280,deliveryTop+5+i*4.5,11,true));
 text('LUOGO DI CONSEGNA',235,deliveryTop+18,8,true,wine);
 grid(232,deliveryTop+28,166,258-deliveryTop-28);
 text(orderEntryLabel(order).toUpperCase()+' N.',232,267,9,true,muted);text(code,232,278,17,true,wine);
 right('LAVORAZIONI',267,9,true,muted);right(String(order.lines.length),279,24,true,wine);

 text('RAIA / PRODUZIONE',14,23,10,true,wine);text('Riepilogo commessa',14,38,22,true);
 text(code,14,49,10,false,muted);doc.setDrawColor(line);doc.line(14,56,196,56);
 let sy=66;
 for(let i=0;i<Math.min(9,order.lines.length);i++){
  const w=order.lines[i],ls=wrap(w.description,135,10);text(String(i+1).padStart(2,'0'),14,sy,10,true,wine);
  ls.slice(0,2).forEach((l,j)=>text(l,27,sy+j*4.5,10));text(quantityLabel(w),168,sy,9,true);sy+=Math.max(13,ls.slice(0,2).length*4.5+5);doc.line(14,sy-4,196,sy-4);
 }
 if(sy<190){text('APPUNTI',14,sy+5,8,true,wine);grid(14,sy+10,182,Math.max(24,210-sy-10));}
 text('PASSAGGI / CONTROLLO FINALE',14,228,9,true,wine);
 for(const [i,label] of ['File verificati','Materiali verificati','Quantità e finiture controllate','Imballaggio e consegna'].entries()){doc.rect(14,237+i*9,3,3);text(label,21,240+i*9,10);doc.line(105,241+i*9,196,241+i*9);}
 endFace();
 const x=224,width=182;
 for(let index=0;index<order.lines.length;index++){
  const work=order.lines[index];
  const fields:[string,string][]=[['QUANTITÀ',quantityLabel(work)],['DATA COMMESSA',fmtDate(order.created)],['CONSEGNA RICHIESTA',fmtDate(work.production?work.production.requestedDate:order.due)],['OPERATORI',assigned(work)],['FORNITORI',work.production?.supplier||''],['MODALITÀ CONSEGNA',work.production?.delivery||'']];
  const selectedTechnicalType=technicalTypeForWork(store,work);
  if(selectedTechnicalType)fields.push(['TIPOLOGIA DI LAVORO',selectedTechnicalType.name]);
  const specs:[string,string][]=[];
  for(const f of workTechnicalFields(store,work).filter(f=>f.enabled&&f.printable!==false&&work.technical?.[f.key]?.trim()))specs.push([f.label.toUpperCase(),work.technical![f.key]]);
  if(work.production?.category==='Libri')fields.push(['INGRESSO / USCITA',[work.production.entryTime,work.production.exitTime].filter(Boolean).join(' / ')],['URGENZA',work.production.urgent?'Urgente':'No']);
  function layout(draw:boolean,size:number,extra=0){
   let y=19;const leading=size*.44,labelSize=Math.max(8,size-2);
   const put=(v:unknown,xx:number,yy:number,ss=size,bold=false,color=ink)=>{if(draw)text(v,xx,yy,ss,bold,color);};
   if(draw)doc.addImage(monogram,'PNG',x,13,10,10,undefined,'FAST');
   for(const l of wrap([order.title||order.number,client?.name].filter(Boolean).join(' · '),166,9)){put(l,x+15,y,9,false,muted);y+=4;}
   y=Math.max(y+7,32);put(orderEntryLabel(order).toUpperCase()+' N. '+code,x,y,10,true,wine);put(`LAVORAZIONE ${index+1} / ${order.lines.length}`,x+113,y,9,true,muted);y+=10;
   for(const l of wrap(work.description,width,18)){put(l,x,y,18,true);y+=7;}y+=3;
   function heading(label:string){if(draw){doc.setFillColor('#f5eff2');doc.roundedRect(x,y-4,width,8,1,1,'F');}put(label,x+3,y+1,9,true,wine);y+=10;}
   function fieldRows(items:[string,string][]){for(let i=0;i<items.length;i+=3){let height=0;for(let j=0;j<3&&items[i+j];j++){const [label,value]=items[i+j],xx=x+j*62;let yy=y;for(const l of wrap(label,58,labelSize)){put(l,xx,yy,labelSize,true,muted);yy+=labelSize*.4;}yy+=1.5;for(const l of wrap(value||'—',58,size)){put(l,xx,yy);yy+=leading;}height=Math.max(height,yy-y);}y+=height+3;}}
   heading('DATI DEL LAVORO');fieldRows(fields);y+=2;
   if(specs.length){heading('CARATTERISTICHE TECNICHE');fieldRows(specs);y+=2;}
   function block(label:string,value:unknown){if(!value)return;put(label,x,y,labelSize,true,wine);y+=5;for(const l of wrap(value,width,size)){put(l,x,y);y+=leading;}y+=3;}
   block('DESCRIZIONE',work.commercialDescription);
   block('COMMENTI DI PRODUZIONE',work.production?.comments);block('ANNOTAZIONI AGGIUNTIVE',work.production?.additionalNotes);
   heading('NOTE LAVORAZIONE');
   const left=wrap(work.notes||'',86,size),right=wrap(work.notesRight||'',86,size),count=Math.max(1,left.length,right.length),spacing=7;
   for(let i=0;i<count;i++){if(left[i])put(left[i],x,y);if(right[i])put(right[i],x+96,y);if(draw){doc.setDrawColor(line);doc.setLineWidth(.25);doc.line(x,y+2,x+86,y+2);doc.line(x+96,y+2,x+182,y+2);}y+=spacing;}y+=5;
   put('APPUNTI DI REPARTO',x,y,8,true,muted);y+=4;if(draw)grid(x,y,width,24+extra);y+=31+extra;
   put('ALTRI OPERATORI / FIRME',x,y,labelSize,true,wine);y+=8;if(draw){doc.setDrawColor(line);doc.line(x,y,x+182,y);}y+=8;
   block('NOTE COMMESSA',order.notes);block('GRUPPO / EVENTO',work.production?.section);
   return y;
  }
  let size=11.5;while(size>9&&layout(false,size)>274)size-=.5;
  if(layout(false,size)>274)throw new Error(`La lavorazione ${index+1} contiene troppo testo per una sola facciata leggibile. Riduci le note o suddividi la lavorazione prima di stampare la cartellina.`);
  doc.addPage([440,330],'landscape');beginFace(doc.getNumberOfPages());doc.addImage(logo,'PNG',83,12,44,21.9,undefined,'FAST');grid(15,43,180,230);doc.setDrawColor(line);doc.setLineWidth(.3);doc.roundedRect(217,7,196,276,2,2);doc.setDrawColor(wine);doc.setLineWidth(1);doc.line(224,7,256,7);doc.setLineWidth(.2);layout(true,size,Math.max(0,272-layout(false,size)));endFace();
 }
 const sheets=doc.getNumberOfPages();
 for(let p=1;p<=sheets;p++){doc.setPage(p);beginFace(p);text(`${orderEntryLabel(order)} n. ${code}  /  ${p} di ${sheets}`,p===1?14:224,288,8,false,muted);endFace();}
 doc.setProperties({title:`Scheda lavoro ${code} - ${order.title||order.number}`,author:'RAIA',subject:'Cartellina di produzione 44 x 33 cm piegabile'});
 return doc.output('blob');
}
