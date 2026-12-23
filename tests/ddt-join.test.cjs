const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript'),path=require('node:path');
require.extensions['.ts']=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,file);
const clean=require('../lib/fic-documents.ts'),status=require('../lib/fic-ddt-status.ts');
class FicError extends Error{constructor(message,status=400){super(message);this.status=status;}}
function setup({mixed=false,linked=false,missing=false,badOptions=false}={}){
 const paths=[],options={create_from:['1','2'],custom_official_option:'preserved'},sources=[1,2].map(id=>({id,type:'delivery_note',number:id,entity:{id:mixed?id:10,name:'Cliente'},merged_in:linked?{id:99}:null}));if(missing)delete sources[0].merged_in;
 const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,'../lib/fic-ddt-join.ts'),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,{exports,require:n=>n.includes('fic-documents')?clean:n.includes('fic-ddt-status')?status:{FicError,ficGet:async(token,url)=>{paths.push(url);if(url.includes('/join?'))return {data:{type:'invoice',entity:{id:10,name:'Cliente'},items_list:[{name:'Righe ufficiali',qty:url.includes('group=1')?4:2,net_price:5,vat:{id:0}}]},options:badOptions?{create_from:['1']}:options};return {data:sources.find(s=>url.endsWith('/'+s.id))};}}});return {...exports,paths,options,sources};
}
(async()=>{
 const api=setup();for(const ids of [[],[1,1],[0],['1'],[1.2]])assert.throws(()=>api.joinIds(ids));
 for(const group of [false,true]){const result=await api.joinDdtData('token',4,[1,2],group);assert.equal(result.options,api.options);assert.equal(result.data.items_list[0].qty,group?4:2);assert.ok(api.paths.some(p=>p===`/c/4/issued_documents/join?ids=1,2&group=${group?1:0}&e_invoice=1`));}
 for(const config of [{mixed:true},{linked:true},{missing:true},{badOptions:true}]){const check=setup(config);await assert.rejects(()=>check.joinDdtData('t',4,[1,2],false));if(!config.badOptions)assert.ok(!check.paths.some(p=>p.includes('/join?')));}
 const verify=setup({linked:true});await verify.verifyJoinedInvoice('t',4,[1,2],99);await assert.rejects(()=>verify.verifyJoinedInvoice('t',4,[1,2],100));
 console.log('PASS official join/group endpoints, unchanged API options, remote-generated rows, same customer, linked/unknown DDT rejection and exact post-create invoice links.');
})().catch(e=>{console.error(e);process.exitCode=1;});

(async()=>{
 const paths=[],exports={};
 const product={id:77,code:'SP',name:'Servizio di stampa',description:'Stampa e finitura',measure:'pz',category:'Servizi',net_price:99,default_vat:{id:5}};
 const ficGet=async(_token,url)=>{
  paths.push(url);
  if(url.includes('/products/77?'))return {data:product};
  const query=new URL(url,'https://api.test').searchParams.get('q');
  assert.ok(query==="code = 'SP'"||query==="code = 'AMB'");
  return query==="code = 'SP'"?{data:[product],total:1}:{data:[{...product,code:'AMB'},{...product,id:78,code:'AMB'}],total:2};
 };
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,'../lib/fic-products.ts'),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,{exports,require:()=>({ficGet,FicError})});
 const source={items_list:[{code:'ALT',name:'Testo già in DDT',description:'Dettagli originali conservati'}]};
 const line={name:'SP',qty:3,net_price:0,vat:{id:0},discount:15};
 const joined={items_list:[line,{...line,qty:4},{code:'ALT',name:'ALT'},{code:'AMB',name:'AMB'}]};
 const {data,warnings}=await exports.fillFicProductRows('token',4,joined,[source]);
 assert.equal(data.items_list[0].name,'Servizio di stampa');
 assert.equal(data.items_list[0].description,product.description);
 assert.equal(data.items_list[0].product_id,77);
 assert.equal(data.items_list[0].qty,3);assert.equal(data.items_list[1].qty,4);
 assert.equal(data.items_list[0].net_price,0);assert.equal(data.items_list[0].vat.id,0);assert.equal(data.items_list[0].discount,15);
 assert.equal(data.items_list[2].description,source.items_list[0].description);
 assert.equal(data.items_list[3].product_id,undefined);
 assert.equal(warnings.length,1);assert.equal(paths.length,2);
 assert.equal(joined.items_list[0].name,'SP');
 const byId=await exports.fillFicProductRows('token',4,{items_list:[{product_id:77,qty:1,net_price:14}]});
 assert.equal(byId.data.items_list[0].description,product.description);
 assert.equal(paths.length,3);
 console.log('PASS SP catalog recovery, original descriptions, duplicate lookup deduplication, ambiguous codes and preserved fiscal values.');
})().catch(error=>{console.error(error);process.exitCode=1;});
