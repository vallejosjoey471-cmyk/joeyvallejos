const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
const React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const actorId='00000000-0000-4000-8000-000000000001';
const targetId='00000000-0000-4000-8000-000000000002';
process.env.NEXT_PUBLIC_SUPABASE_URL='https://unit-test.invalid';
process.env.SUPABASE_AUTH_ADMIN_KEY='unit-test-only';
function compile(file,mocks){
 const filename=require('node:path').resolve(file);const mod=new Module(filename,module);mod.filename=filename;mod.paths=Module._nodeModulePaths(process.cwd());
 mod.require=id=>id in mocks?mocks[id]:require(id);
 mod._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,filename);
 return mod.exports;
}
function fixture(options={}){
 const events=[];let removed=false,verifyCalls=0,clientCalls=0;
 const actor={id:actorId,email:'admin@example.test',app_metadata:{},...options.actor};
 const manager={id:actorId,role:'admin',can_manage_users:true,...options.manager};
 const target={id:targetId,full_name:'Test Engineer',role:'engineering',can_manage_users:false,can_approve:false,...options.target};
 const authUser={id:targetId,app_metadata:{personnel_id:'1234-5678'},...options.authUser};
 function result(data,error=null){return {data,error};}
 function query(table,privileged){
  let audit;
  const api={select(){return api;},eq(){return api;},single:async()=>{
   if(table==='profiles')return privileged?result(options.missingTarget?null:target,options.missingTarget?{message:'missing'}:null):result(manager);
   if(table==='audit_logs')return result(options.requestAuditFails?null:{id:'audit-request'},options.requestAuditFails?{message:'fail'}:null);
   throw Error('Unexpected query');
  },insert(entry){assert.equal(table,'audit_logs');audit=entry;events.push({kind:'audit',entry});return api;},then(resolve,reject){return Promise.resolve(result(null,options.completionAuditFails&&audit?.activity==='Personnel account deleted'?{message:'failed'}:null)).then(resolve,reject);}};
  return api;
 }
 const caller={auth:{getUser:async()=>result({user:options.unauthenticated?null:actor})},from:table=>query(table,false)};
 const admin={from:table=>query(table,true),auth:{admin:{getUserById:async()=>result({user:authUser}),deleteUser:async(id,soft)=>{assert.equal(id,targetId);assert.equal(soft,true);events.push({kind:'delete',id,soft});if(options.deleteFails)return result({user:null},{message:'unavailable'});removed=true;return result({user:{...authUser,deleted_at:new Date().toISOString()}});}}}};
 const endpoint=compile('app/api/admin/personnel-delete/route.ts',{
  'next/server':{NextResponse:{json:(body,init)=>Response.json(body,init)}},
  '@supabase/supabase-js':{createClient:()=>{clientCalls++;return admin;}},
  '@/lib/server':{serverSupabase:async()=>caller},
  '@/lib/admin-password':{verifyAdminPassword:async request=>{verifyCalls++;return request.headers.get('x-admin-password')==='correct-password';}},
  '@/lib/personnel-id':{personnelId:()=> '1234-5678'}
 });
 async function request(payload={userId:targetId,reason:'Personnel replacement'},headers={}){
  const req=new Request('https://app.example.test/api/admin/personnel-delete',{method:'POST',headers:{Authorization:'Bearer test-session','Content-Type':'application/json','x-admin-password':'correct-password',...headers},body:typeof payload==='string'?payload:JSON.stringify(payload)});req.nextUrl=new URL(req.url);
  const response=await endpoint.POST(req);return {status:response.status,body:await response.json(),cache:response.headers.get('cache-control')};
 }
 return {request,events,get removed(){return removed;},get verifyCalls(){return verifyCalls;},get clientCalls(){return clientCalls;}};
}
test('missing bearer and foreign origin cannot reach account deletion',async()=>{
 for(const headers of [{Authorization:''},{Origin:'https://attacker.example.test'}]){const f=fixture();const r=await f.request(undefined,headers);assert([401,403].includes(r.status));assert.equal(f.removed,false);assert.equal(f.clientCalls,0);}
});
test('invalid JSON, invalid target, missing/short/long/control-character reasons fail without mutations',async()=>{
 for(const body of ['{bad',null,{}, {userId:'invalid',reason:'Valid reason'},{userId:targetId,reason:''},{userId:targetId,reason:'    '},{userId:targetId,reason:'abcd'},{userId:targetId,reason:'x'.repeat(1001)},{userId:targetId,reason:'Bad\u0000reason'}]){
  const f=fixture();const r=await f.request(body);assert.equal(r.status,400);assert.equal(f.removed,false);assert.equal(f.events.length,0);
 }
});
test('oversized request fails before a privileged client is constructed',async()=>{const f=fixture();assert.equal((await f.request({userId:targetId,reason:'x'.repeat(9000)})).status,413);assert.equal(f.clientCalls,0);});
test('a session and user-management administrator permission are both required',async()=>{
 for(const option of [{unauthenticated:true},{manager:{role:'engineering'}},{manager:{can_manage_users:false}},{actor:{app_metadata:{personnel_access:{blocked:true}}}}]){const f=fixture(option);assert([401,403].includes((await f.request()).status));assert.equal(f.clientCalls,0);assert.equal(f.removed,false);}
});
test('self-deletion is rejected',async()=>{const f=fixture();assert.equal((await f.request({userId:actorId,reason:'Valid reason'})).status,403);assert.equal(f.clientCalls,0);});
test('fresh correct administrator password is mandatory for every deletion request',async()=>{
 for(const password of ['', 'incorrect']){const f=fixture();assert.equal((await f.request(undefined,{'x-admin-password':password})).status,403);assert.equal(f.verifyCalls,1);assert.equal(f.clientCalls,0);assert.equal(f.removed,false);}
 const f=fixture();await f.request();await f.request();assert.equal(f.verifyCalls,2);
});
test('Admin, Client and privileged personnel targets cannot be deleted',async()=>{
 for(const target of [{role:'admin'},{role:'client'},{can_manage_users:true},{can_approve:true}]){const f=fixture({target});assert.equal((await f.request()).status,403);assert.equal(f.events.length,0);}
});
test('missing target fails safely',async()=>{const f=fixture({missingTarget:true});assert.equal((await f.request()).status,404);assert.equal(f.removed,false);});
test('deletion fails closed if its reason cannot be durably recorded',async()=>{const f=fixture({requestAuditFails:true});assert.equal((await f.request()).status,502);assert.equal(f.removed,false);assert.equal(f.events.some(x=>x.kind==='delete'),false);});
test('Engineering and MPDC deletions retain reason and actor before irreversible Auth deletion',async()=>{
 for(const role of ['engineering','mpdc']){
  const f=fixture({target:{role}});const r=await f.request({userId:targetId,reason:'  Office personnel replaced  '});assert.equal(r.status,200);assert.equal(r.body.deleted,true);assert.equal(r.body.userId,targetId);assert.equal(r.cache,'private, no-store');
  assert.deepEqual(f.events.map(x=>x.kind),['audit','delete','audit']);assert.equal(f.events[0].entry.user_id,actorId);assert.equal(f.events[0].entry.details.reason,'Office personnel replaced');assert.equal(f.events[0].entry.details.target_user_id,targetId);assert.equal(f.events[2].entry.activity,'Personnel account deleted');
  assert(!JSON.stringify(f.events).includes('correct-password'));
 }
});
test('Auth failure reports failure and retains the request reason',async()=>{const f=fixture({deleteFails:true});const r=await f.request();assert.equal(r.status,502);assert.equal(f.removed,false);assert.equal(r.body.deleted,undefined);assert.equal(f.events.at(-1).entry.activity,'Personnel account deletion failed');});
test('completion audit failure reports actual deletion with a warning and prior reason retained',async()=>{const f=fixture({completionAuditFails:true});const r=await f.request();assert.equal(r.status,200);assert.equal(r.body.deleted,true);assert.match(r.body.warning,/reason is recorded/);assert.equal(f.removed,true);});
test('already deleted identity is idempotent after password authorization',async()=>{const f=fixture({authUser:{deleted_at:'2026-11-15T00:00:00Z'}});const r=await f.request();assert.equal(r.status,200);assert.equal(r.body.alreadyDeleted,true);assert.equal(f.verifyCalls,1);assert.equal(f.events.length,0);});
test('confirmation UI requires a reason, explains permanent access deletion and retains history',()=>{
 const Dialog=compile('components/personnel-delete-dialog.tsx',{}).default;
 const html=renderToStaticMarkup(React.createElement(Dialog,{target:{id:targetId,full_name:'Test Engineer'},busy:false,error:'',onClose(){},onSave:async()=>{}}));
 assert.match(html,/Reason for deletion/);assert.match(html,/<textarea[^>]*required=""[^>]*minLength="5"[^>]*maxLength="1000"/);assert.match(html,/administrator password/);assert.match(html,/cannot be undone/);assert.match(html,/evaluations, application history and audit records are retained/);assert.match(html,/<button[^>]*disabled=""[^>]*>Continue to delete/);
 const busy=renderToStaticMarkup(React.createElement(Dialog,{target:{id:targetId},busy:true,error:'',onClose(){},onSave:async()=>{}}));assert.match(busy,/<textarea[^>]*disabled=""/);assert.match(busy,/Deleting/);
});
