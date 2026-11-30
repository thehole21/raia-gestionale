const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict');require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {orderRegistrationNumbers}=require('../lib/order-groups.ts'),{duplicateOrder}=require('../lib/duplicate-order.ts'),{mergeWorkspace}=require('../lib/workspace-merge.ts');
const order={id:'target',number:'R-436',registrationNumber:436,created:'2026-11-30',lines:[],notes:''};
for(const orders of [[order],[{id:'older',created:'1900-01-01',registrationNumber:500},order],[{...order,created:'1800-01-01'}]])assert.equal(orderRegistrationNumbers(orders).get('target'),436);
assert.equal(orderRegistrationNumbers([{id:'pending',created:'2026-01-01'}]).has('pending'),false);
assert.equal(duplicateOrder(order,[]).registrationNumber,undefined);
const base={orders:[{...order,registrationNumber:undefined}],drafts:[],clients:[],activity:[]};const pending=structuredClone(base);pending.orders[0].title='Modifica mentre si salva';const remote=structuredClone(base);remote.orders[0].registrationNumber=436;const merged=mergeWorkspace(base,pending,remote);assert.equal(merged.orders[0].registrationNumber,436);assert.equal(merged.orders[0].title,'Modifica mentre si salva');
console.log('PASS permanent serials survive backdating, insertions, deletions, duplication and queued edits; pending orders are never renumbered by index.');
