const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const Module=require('node:module');const ts=require('typescript');
function fixture(options={}){
 const events=[];let mode='sequential';
 const user={id:'admin-1',email:'admin@example.test'};
 const caller={auth:{getUser:async()=>({data:{user:options.signedOut?null:user}})},from:()=>({select(){return this;},eq(){return this;},single:async()=>({data:{role:options.role||'admin'}})})};
 const admin={from(table){const filters=[];let mutation;
  const query={select(){return query;},eq(key,value){filters.push([key,value]);return query;},update(payload){mutation=payload;events.push({type:'update',payload,filters});return query;},single:async()=>({data:options.missing?null:{workflow_mode:mode,updated_at:'2026-11-16T00:00:00Z'}}),maybeSingle:async()=>{if(options.updateError)return {error:{message:'db error'}};if(options.conflict)return {data:null};mode=mutation.workflow_mode;return {data:{workflow_mode:mode}};},insert:async entry=>{events.push({type:'audit',entry});return {error:options.auditError?{message:'audit failed'}:null};}};return query;
 }};
 const filename=require('node:path').resolve('app/api/admin/workflow-settings/route.ts');const mod=new Module(filename,module);mod.filename=filename;mod.paths=Module._nodeModulePaths(process.cwd());
 const mocks={'next/server':{NextResponse:{json:(body,init)=>Response.json(body,init)}},'@/lib/server':{serverSupabase:async()=>caller},'@supabase/supabase-js':{createClient:()=>admin},'@/lib/admin-password':{verifyAdminPassword:async request=>request.headers.get('x-admin-password')==='correct'}};
 mod.require=id=>id in mocks?mocks[id]:require(id);mod._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,filename);
 async function request(body={mode:'parallel'},headers={}){const req=new Request('https://app.example.test/api/admin/workflow-settings',{method:'POST',headers:{Authorization:'Bearer test','x-admin-password':'correct',...headers},body:typeof body==='string'?body:JSON.stringify(body)});req.nextUrl=new URL(req.url);const response=await mod.exports.POST(req);return {status:response.status,body:await response.json()};}
 return {request,events,get mode(){return mode;}};
}
process.env.SUPABASE_AUTH_ADMIN_KEY='test-only';process.env.NEXT_PUBLIC_SUPABASE_URL='https://test.invalid';
test('only authenticated administrators with their password can save',async()=>{
 for(const [options,headers,status] of [[{}, {Authorization:''},401],[{signedOut:true},{},401],[{role:'engineering'},{},403],[{role:'mpdc'},{},403],[{}, {'x-admin-password':'wrong'},403],[{}, {Origin:'https://other.example.test'},403]]){
 const f=fixture(options);assert.equal((await f.request(undefined,headers)).status,status);assert.equal(f.events.length,0);
 }
});
test('rejects invalid payloads before changing settings',async()=>{
 for(const body of ['{bad',null,{}, {mode:'invalid'}]){const f=fixture();assert.equal((await f.request(body)).status,400);assert.equal(f.events.length,0);}
});
test('save targets only singleton row and records actor without credentials',async()=>{
 const f=fixture();const r=await f.request();assert.equal(r.status,200);assert.equal(r.body.mode,'parallel');
 assert.deepEqual(f.events[0].filters,[['id',true],['updated_at','2026-11-16T00:00:00Z']]);
 assert.equal(f.events[1].entry.user_id,'admin-1');assert.equal(f.events[1].entry.details.previous_mode,'sequential');assert(!JSON.stringify(f.events).includes('correct'));
 const same=await f.request();assert.equal(same.status,200);assert.equal(f.events.length,2);
});
test('missing settings, conflicts and database failures produce errors, audit failure reports a saved change',async()=>{
 for(const [option,status] of [['missing',503],['conflict',409],['updateError',500]]){const f=fixture({[option]:true});assert.equal((await f.request()).status,status);assert.equal(f.mode,'sequential');assert.equal(f.events.some(event=>event.type==='audit'),false);}
 const f=fixture({auditError:true});const r=await f.request();assert.equal(r.status,200);assert.equal(f.mode,'parallel');assert.match(r.body.warning,/audit entry/);
});
