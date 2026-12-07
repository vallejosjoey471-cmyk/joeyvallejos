import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire,Module} from 'node:module';
import ts from 'typescript';
const require=createRequire(import.meta.url);
function compile(source,mocks={}){const m=new Module(import.meta.filename);m.filename=import.meta.filename;m.paths=Module._nodeModulePaths(process.cwd());m.require=id=>id in mocks?mocks[id]:require(id);m._compile(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,import.meta.filename);return m.exports;}
const crypto=compile(await readFile(new URL('../lib/registration-otp.ts',import.meta.url),'utf8'));
const rules=compile(await readFile(new URL('../lib/password-rules.ts',import.meta.url),'utf8'));
test('three-step recovery verifies OTP before issuing a single-use password reset grant',async()=>{
 const oldKey=process.env.SUPABASE_AUTH_ADMIN_KEY;process.env.SUPABASE_AUTH_ADMIN_KEY='test-only-key';
 let exists=true,confirmed=true,updates=0,sends=0,sendFailed=false,lastCode;
 const rows=new Map();const user={id:'client-id',phone:'639123456789',phone_confirmed_at:'2026-11-17T00:00:00Z'};
 const admin={
  from:table=>table==='profiles'?{select:()=>({eq:()=>({eq:()=>({maybeSingle:async()=>({data:exists?{id:user.id,full_name:'Test Client'}:null,error:null})})})})}:{select:()=>{const conditions=[];const query={eq:(key,value)=>{conditions.push([key,value]);return query;},maybeSingle:async()=>({data:[...rows.values()].find(row=>conditions.every(([key,value])=>row[key]===value))||null,error:null})};return query;},update:values=>{
   const conditions=[];
   const apply=()=>{const row=[...rows.values()].find(row=>conditions.every(([key,value])=>row[key]===value));if(!row)return {data:null,error:{message:'No matching challenge'}};Object.assign(row,values);return {data:{id:row.id},error:null};};
   const chain={eq:(key,value)=>{conditions.push([key,value]);return chain;},select:()=>({single:async()=>apply()}),then:resolve=>resolve(apply())};return chain;
  }},
  rpc:async(name,args)=>{
   if(name==='start_registration_otp'){
    for(const row of rows.values())if(row.phone===args.p_phone&&['pending','sent'].includes(row.state))row.state='invalid';
    rows.set(args.p_id,{id:args.p_id,phone:args.p_phone,binding:args.p_binding,code_hash:args.p_code_hash,state:'pending',attempts:0,expires_at:new Date(Date.now()+300000).toISOString()});return {data:{id:args.p_id},error:null};
   }
   const row=rows.get(args.p_id);
   if(!row||row.state!=='sent'||row.phone!==args.p_phone||row.binding!==args.p_binding||row.attempts>=5||Date.parse(row.expires_at)<=Date.now())return {data:false,error:null};
   row.attempts++;if(row.code_hash!==args.p_code_hash)return {data:false,error:null};row.state='used';return {data:true,error:null};
  },
  auth:{admin:{getUserById:async()=>({data:{user:{...user,phone_confirmed_at:confirmed?user.phone_confirmed_at:null}},error:null}),updateUserById:async(id,values)=>{assert.equal(id,user.id);assert.equal(values.password,'Strong@1234!');updates++;return {error:null};}}}
 };
 try{
  const route=compile(await readFile(new URL('../app/api/auth/recover/route.ts',import.meta.url),'utf8'),{
   'next/server':{NextResponse:{json:(data,options)=>Response.json(data,options)}},'@supabase/supabase-js':{createClient:()=>admin},
   '@/lib/registration-otp':crypto,'@/lib/password-rules':rules,'@/lib/sms-provider.mjs':{smsConfiguration:()=>({provider:'textbee'})},
   '@/lib/registration-otp-sms.mjs':{sendRegistrationOtp:async(config,phone,code)=>{sends++;lastCode=code;assert.equal(phone,'+639123456789');assert.match(code,/^\d{6}$/);if(sendFailed)throw Error('Provider failed');}}
  });
  const request=async(payload,origin='https://example.test')=>{const req=new Request('https://example.test/api/auth/recover',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(payload)});req.nextUrl=new URL(req.url);return route.POST(req);};
  const send={action:'send',phone:'+639123456789'};
  const first=await request(send);assert.equal(first.status,200);const sent=await first.json();assert.equal(sent.clientName,'Test Client');
  const challenge=sent.challengeId;assert.equal(sends,1);assert.equal(updates,0);
  const verify={action:'verify',phone:send.phone,challengeId:challenge,code:lastCode};
  const password={password:'Strong@1234!',confirm:'Strong@1234!'};
  assert.equal((await request({...verify,action:'reset',...password})).status,400);assert.equal(updates,0);
  const wrongCode=lastCode==='000000'?'111111':'000000';const wrong=await request({...verify,code:wrongCode});assert.equal(wrong.status,400);assert.equal((await wrong.json()).error,'Incorrect OTP. Please try again.');
  const verified=await request(verify);assert.equal(verified.status,200);const grant=await verified.json();
  assert.equal(grant.verified,true);assert.match(grant.resetToken,/^[0-9a-f]{64}$/);assert.equal(updates,0);
  assert.notEqual(rows.get(challenge).code_hash,grant.resetToken);assert.notEqual(rows.get(challenge).binding,crypto.otpHash(crypto.otpHash('test-only-key','BuildTrack password recovery v1'),JSON.stringify(['password-recovery',user.id,send.phone])));
  assert.equal((await request(verify)).status,400);assert.equal(updates,0);
  const reset={action:'reset',phone:send.phone,challengeId:challenge,resetToken:grant.resetToken,...password};
  assert.equal((await request({...reset,password:'weak',confirm:'weak'})).status,400);
  assert.equal((await request({...reset,confirm:'Wrong!123'})).status,400);
  assert.equal((await request({...reset,resetToken:'0'.repeat(64)})).status,400);assert.equal(updates,0);
  assert.equal((await request(reset)).status,200);assert.equal(updates,1);
  assert.equal((await request(reset)).status,400);assert.equal(updates,1);
  const second=await (await request(send)).json();const secondVerify={...verify,challengeId:second.challengeId,code:lastCode};
  const secondGrant=await (await request(secondVerify)).json();rows.get(second.challengeId).expires_at=new Date(0).toISOString();
  assert.equal((await request({...reset,challengeId:second.challengeId,resetToken:secondGrant.resetToken})).status,400);assert.equal(updates,1);
  const third=await (await request(send)).json();const thirdVerify={...verify,challengeId:third.challengeId,code:lastCode};
  const thirdGrant=await (await request(thirdVerify)).json();await request(send);
  assert.equal((await request({...reset,challengeId:third.challengeId,resetToken:thirdGrant.resetToken})).status,400);
  const expired=await (await request(send)).json();const expiredCode=lastCode;rows.get(expired.challengeId).expires_at=new Date(0).toISOString();
  const expiredResponse=await request({...verify,challengeId:expired.challengeId,code:expiredCode});assert.equal(expiredResponse.status,400);assert.equal((await expiredResponse.json()).error,'Your OTP has expired. Request a new code.');
  const locked=await (await request(send)).json();const correctCode=lastCode;const incorrectCode=correctCode==='000000'?'111111':'000000';
  for(let attempt=1;attempt<=5;attempt++){
   const response=await request({...verify,challengeId:locked.challengeId,code:incorrectCode});assert.equal(response.status,400);
   assert.equal((await response.json()).error,attempt===5?'You have reached 5 failed OTP attempts. Request a new code.':'Incorrect OTP. Please try again.');
  }
  const afterLimit=await request({...verify,challengeId:locked.challengeId,code:correctCode});assert.equal((await afterLimit.json()).error,'You have reached 5 failed OTP attempts. Request a new code.');assert.equal(updates,1);
  confirmed=false;let sentBefore=sends;const unconfirmed=await request(send);assert.equal(unconfirmed.status,404);assert.equal((await unconfirmed.json()).error,'No registered account was found for this contact number.');assert.equal(sends,sentBefore);
  exists=false;const unknown=await request(send);assert.equal(unknown.status,404);assert.equal((await unknown.json()).error,'No registered account was found for this contact number.');assert.equal(sends,sentBefore);assert.equal((await request(verify)).status,400);
  exists=true;confirmed=true;sendFailed=true;assert.equal((await request(send)).status,502);assert.ok([...rows.values()].some(row=>row.state==='invalid'));
  assert.equal((await request(send,'https://other.test')).status,403);assert.equal((await request({...send,phone:'invalid'})).status,400);
 }finally{if(oldKey===undefined)delete process.env.SUPABASE_AUTH_ADMIN_KEY;else process.env.SUPABASE_AUTH_ADMIN_KEY=oldKey;}
});
