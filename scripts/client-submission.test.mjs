import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {submitClientApplication} from '../lib/client-submission.ts';
import {trackingQrUrl,referenceQrImage} from '../lib/tracking-qr.ts';
const application={id:'app-1',applicant_id:'client-1',reference_number:'BP-2026-000123',status:'Draft'};
const submitted={...application,status:'Pending Engineering Review',submitted_at:'2026-11-12T00:00:00Z',tracking_token:'existing-private-token'};
function harness(overrides={}){const receipts=[];const calls=[];return {receipts,calls,deps:{sessionUserId:async()=>application.applicant_id,isCurrentOwner:()=>true,submit:async id=>{calls.push(['submit',id]);},load:async()=>submitted,onReceipt:app=>receipts.push(app),onLoaded:async app=>calls.push(['loaded',app.id]),...overrides}};}
test('confirmed submit queues success before read, then uses database token',async()=>{const h=harness();await submitClientApplication(application,'client-1',h.deps);assert.equal(h.receipts.length,2);assert.equal(h.receipts[0].reference_number,application.reference_number);assert.equal(h.receipts[0].tracking_token,undefined);assert.equal(h.receipts[1].tracking_token,'existing-private-token');assert.deepEqual(h.calls,[['submit','app-1'],['loaded','app-1']]);});
test('failed submit never emits a success receipt or QR',async()=>{const h=harness({submit:async()=>{throw new Error('RPC failed');}});await assert.rejects(submitClientApplication(application,'client-1',h.deps),/RPC failed/);assert.deepEqual(h.receipts,[]);});
test('post-submit read failure preserves success without a second submit',async()=>{const h=harness({load:async()=>{throw new Error('offline');}});await submitClientApplication(application,'client-1',h.deps);assert.equal(h.receipts.length,1);assert.equal(h.receipts[0].tracking_token,undefined);assert.equal(h.receipts[0].status,'Submitted');assert.equal(h.receipts[0].submitted_at,undefined);assert.equal(h.calls.filter(c=>c[0]==='submit').length,1);});
test('wrong owner or session never submits',async()=>{const h=harness({sessionUserId:async()=> 'someone-else'});await assert.rejects(submitClientApplication(application,'client-1',h.deps),/sign in/);assert.deepEqual(h.receipts,[]);assert.deepEqual(h.calls,[]);const wrong=harness();await assert.rejects(submitClientApplication(application,'someone-else',wrong.deps));assert.deepEqual(wrong.calls,[]);});
test('session switch after submit cannot expose a previous client receipt',async()=>{let owner='client-1';const h=harness({sessionUserId:async()=>owner,submit:async()=>{owner='other-client';}});await submitClientApplication(application,'client-1',h.deps);assert.deepEqual(h.receipts,[]);});
test('unconfirmed follow-up rows cannot supply a tracking token',async()=>{for(const row of [{...submitted,applicant_id:'other-client'},application,{...submitted,id:'other-app'}]){const h=harness({load:async()=>row});await submitClientApplication(application,'client-1',h.deps);assert.equal(h.receipts.length,1);assert.equal(h.receipts[0].tracking_token,undefined);}});
test('tracking URL preserves existing route/token and configured base',()=>{assert.equal(trackingQrUrl('secret/token','https://portal.test'),'https://portal.test/track/secret%2Ftoken');assert.equal(trackingQrUrl('token','https://preview.test','https://public.test'),'https://public.test/track/token');});
test('download image keeps QR quiet zone intact and places reference below code',()=>{const operations=[];const qr={};const context={fillRect:(...args)=>operations.push(['background',...args]),drawImage:(...args)=>operations.push(['qr',...args]),fillText:(...args)=>operations.push(['text',...args])};const card={getContext:()=>context,toDataURL:type=>{assert.equal(type,'image/png');return 'data:image/png;test';}};assert.equal(referenceQrImage(qr,application.reference_number,card),'data:image/png;test');assert.equal(card.width,520);assert.equal(card.height,600);const image=operations.find(o=>o[0]==='qr');assert.deepEqual(image,['qr',qr,40,24,440,440]);const reference=operations.find(o=>o[0]==='text'&&o[1]===application.reference_number);assert(reference);assert(reference[3]>24+440);assert.deepEqual(operations[0],['background',0,0,520,600]);});
test('portal submit handler records the owner receipt with one submit RPC',async()=>{
 const source=await readFile(new URL('../components/portal.tsx',import.meta.url),'utf8');
 const begin=source.indexOf('  async function submitClientWithReceipt(');
 const finish=source.indexOf('  async function createApplicationFromData(',begin);
 assert(begin>=0&&finish>begin);
 const ts=await import('typescript');
 const code=ts.default.transpileModule(source.slice(begin,finish),{compilerOptions:{target:ts.default.ScriptTarget.ES2020}}).outputText;
 let selected=application,apps=[application],refreshes=0;
 const receipts=[],calls=[];
 const query={select:()=>query,eq:()=>query,single:async()=>({data:submitted})};
 const context={db:{auth:{getSession:async()=>({data:{session:{user:{id:'client-1'}}}})},from:()=>query},profile:{id:'client-1',role:'client'},activeProfile:{current:{id:'client-1',role:'client'}},receiptVersion:{current:0},receiptActive:{current:false},rpc:async(name,args)=>calls.push([name,args]),setSelected:update=>{selected=update(selected);},setApps:update=>{apps=update(apps);},setSubmissionReceipt:receipt=>receipts.push(receipt),notify:()=>{},refresh:async()=>{refreshes++;}};
 const submit=new Function('submitClientApplication','context','const {db,profile,activeProfile,receiptVersion,receiptActive,rpc,setSelected,setApps,setSubmissionReceipt,notify,refresh}=context;'+code+';return submitClientWithReceipt;')(submitClientApplication,context);
 await submit(application);
 assert.deepEqual(calls,[['submit_application',{app_id:'app-1'}]]);
 assert.equal(receipts.length,2);
 assert(receipts.every(receipt=>receipt.ownerId==='client-1'));
 assert.equal(receipts[1].application.tracking_token,submitted.tracking_token);
 assert.deepEqual(selected,submitted);
 assert.deepEqual(apps,[submitted]);
 assert.equal(refreshes,1);
});

test('dismissed success receipt does not reopen or load details after slow follow-up read',async()=>{let release;let active=true;const pending=new Promise(resolve=>{release=resolve;});const h=harness({isReceiptActive:()=>active,load:async()=>pending});const work=submitClientApplication(application,'client-1',h.deps);while(h.receipts.length===0)await new Promise(resolve=>setTimeout(resolve,0));active=false;release(submitted);await work;assert.equal(h.receipts.length,1);assert.equal(h.calls.some(c=>c[0]==='loaded'),false);});
