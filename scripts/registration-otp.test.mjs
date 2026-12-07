import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire,Module} from 'node:module';
import ts from 'typescript';
import {PGlite} from '@electric-sql/pglite';
import {sendRegistrationOtp} from '../lib/registration-otp-sms.mjs';
const require=createRequire(import.meta.url);
const cryptoSource=await readFile(new URL('../lib/registration-otp.ts',import.meta.url),'utf8');
function compile(source,mocks={}){const m=new Module(import.meta.filename);m.filename=import.meta.filename;m.paths=Module._nodeModulePaths(process.cwd());m.require=id=>id in mocks?mocks[id]:require(id);m._compile(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,import.meta.filename);return m.exports;}
const crypto=compile(cryptoSource);
test('OTP is six digits and hashes bind code, challenge, phone and registration details',()=>{
 const otp=crypto.newRegistrationOtp('test-secret','+639123456789');assert.match(otp.code,/^\d{6}$/);assert.notEqual(otp.code,otp.hash);
 assert.equal(otp.hash,crypto.registrationCodeHash('test-secret',otp.id,'+639123456789',otp.code));
 assert.notEqual(otp.hash,crypto.registrationCodeHash('test-secret',otp.id,'+639123456780',otp.code));
 const details={first:'Test',middle:'',last:'Client',phone:'+639123456789',username:'test.client',password:'Strong@1234!'};
 for(const field of Object.keys(details))assert.notEqual(crypto.registrationBinding('key',details),crypto.registrationBinding('key',{...details,[field]:details[field]+'x'}));
});
test('TextBee OTP request uses a dedicated fixed message; rejects uncertain or failed sends',async()=>{
 const config={provider:'textbee',key:'test',deviceId:'device',simSubscriptionId:2};
 await sendRegistrationOtp(config,'+639123456789','123456',async(url,options)=>{
  assert.equal(url,'https://api.textbee.dev/api/v1/gateway/send-sms');assert.equal(options.headers['x-api-key'],'test');
  const body=JSON.parse(options.body);assert.deepEqual(body.recipients,['+639123456789']);assert.equal(body.deviceId,'device');assert.equal(body.simSubscriptionId,2);assert.match(body.message,/123456/);assert.match(body.message,/5 minutes/);
  return Response.json({data:{success:true,smsBatchId:'batch',recipientCount:1}});
 });
 for(const response of [()=>Response.json({}),()=>Response.json({data:{success:false}}),()=>Response.json({error:'bad'},{status:401}),()=>new Response('bad')])await assert.rejects(()=>sendRegistrationOtp(config,'+639123456789','123456',async()=>response()));
 await assert.rejects(()=>sendRegistrationOtp({...config,provider:'other'},'+639123456789','123456'));
});
test('database enforces expiry, five attempts, resend invalidation, rate limits, one-time use and private access',async()=>{
 const db=new PGlite();
 try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,raw_user_meta_data jsonb default '{}',raw_app_meta_data jsonb default '{}');create table public.profiles(id uuid primary key,full_name text,contact_number text,role text default 'client');create table public.notifications(user_id uuid,title text,message text);");
 await db.exec(await readFile(new URL('../supabase/migrations/022_registration_otp.sql',import.meta.url),'utf8'));
 const phone='+639123456789';let counter=0;
 const start=async(p=phone,ip='ip')=>{const id='00000000-0000-4000-8000-'+String(++counter).padStart(12,'0');const r=await db.query('select public.start_registration_otp($1,$2,$3,$4,$5) as v',[id,p,ip,'binding','hash']);return r.rows[0].v;};
 const sent=async(id)=>db.query("update public.registration_otps set state='sent' where id=$1",[id]);
 const consume=async(id,p=phone,binding='binding',hash='hash')=>(await db.query('select public.consume_registration_otp($1,$2,$3,$4) as v',[id,p,binding,hash])).rows[0].v;
 const first=await start();assert.ok(first.id);assert.equal((await start()).status,429);
 assert.equal(await consume(first.id),false);await sent(first.id);
 assert.equal(await consume(first.id,'+639000000000'),false);assert.equal(await consume(first.id,phone,'changed'),false);
 for(let i=0;i<5;i++)assert.equal(await consume(first.id,phone,'binding','wrong'),false);
 assert.equal(await consume(first.id),false);
 await db.query("update public.registration_otps set created_at=now()-interval '61 seconds' where id=$1",[first.id]);
 const second=await start();await sent(second.id);assert.equal(await consume(second.id),true);assert.equal(await consume(second.id),false);
 await db.exec("update public.registration_otps set created_at=now()-interval '61 seconds'");
 const expired=await start();await sent(expired.id);await db.query("update public.registration_otps set expires_at=now()-interval '1 second',created_at=now()-interval '61 seconds' where id=$1",[expired.id]);assert.equal(await consume(expired.id),false);
 const old=await start();await sent(old.id);await db.query("update public.registration_otps set created_at=now()-interval '61 seconds' where id=$1",[old.id]);
 const replacement=await start();await sent(replacement.id);assert.equal(await consume(old.id),false);assert.equal(await consume(replacement.id),true);
 await db.exec("update public.registration_otps set created_at=now()-interval '61 seconds'");assert.equal((await start()).status,429);
 for(const role of ['anon','authenticated']){
  await db.exec('set role '+role);await assert.rejects(()=>db.query('select * from public.registration_otps'));
  await assert.rejects(()=>db.query("select public.consume_registration_otp('00000000-0000-4000-8000-000000000001',$1,'binding','hash')",[phone]));await db.exec('reset role');
 }
 await db.exec('create trigger test_new_profile after insert on auth.users for each row execute function public.new_profile()');
 await db.query('insert into auth.users(id,raw_user_meta_data) values($1,$2)',['10000000-0000-4000-8000-000000000001',JSON.stringify({full_name:'Bypass',contact_verified:true})]);
 assert.equal((await db.query('select count(*)::int as n from public.profiles')).rows[0].n,0);
 await db.query('insert into auth.users(id,raw_app_meta_data) values($1,$2)',['10000000-0000-4000-8000-000000000002',JSON.stringify({registration_source:'client_registration',contact_verified:true})]);
 assert.equal((await db.query('select count(*)::int as n from public.profiles')).rows[0].n,1);
 }finally{await db.close();}
});
test('registration endpoint refuses missing/invalid OTP and creates an account only after atomic verification',async()=>{
 const source=await readFile(new URL('../app/api/auth/register/route.ts',import.meta.url),'utf8');
 let created=0,verified=false,reserved=0,completed=0;let accounts=[];
 const admin={from:()=>({select:()=>({eq:()=>({limit:async()=>({data:[],error:null})})})}),rpc:async(name)=>name==='consume_registration_otp'?{data:verified,error:null}:(reserved++,{data:{error:'Wait',status:429},error:null}),auth:{admin:{listUsers:async()=>({data:{users:accounts}}),createUser:async options=>{created++;assert.equal(options.app_metadata.contact_verified,true);return {data:{user:{id:'new-client',app_metadata:options.app_metadata}},error:null};}}}};
 const oldKey=process.env.SUPABASE_AUTH_ADMIN_KEY;process.env.SUPABASE_AUTH_ADMIN_KEY='test-key';
 try{
 const route=compile(source,{'next/server':{NextResponse:{json:(data,options)=>Response.json(data,options)}},'@supabase/supabase-js':{createClient:()=>admin},'@/lib/password-rules':{isStrongPassword:()=>true,passwordRequirement:'Strong password required'},'@/lib/username-validation':{validateUsername:()=>null},'@/lib/registration-otp':crypto,'@/lib/verified-client-profile':{ensureVerifiedClientProfile:async(db,user)=>{assert.equal(user.id,'new-client');assert.equal(user.app_metadata.contact_verified,true);completed++;}},'@/lib/sms-provider.mjs':{smsConfiguration:()=>({provider:'textbee'})},'@/lib/registration-otp-sms.mjs':{sendRegistrationOtp:async()=>{throw Error('Should not send');}}});
 const payload={first_name:'Test',middle_name:'',last_name:'Client',contact_number:'+639123456789',username:'test.client',password:'Strong@1234!',confirm:'Strong@1234!'};
 const request=async(body,origin='https://example.test')=>{const req=new Request('https://example.test/api/auth/register',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)});req.nextUrl=new URL(req.url);return route.POST(req);};
 assert.equal((await request(payload)).status,400);assert.equal(created,0);
 const body={...payload,action:'verify',code:'123456',challengeId:'00000000-0000-4000-8000-000000000001'};
 assert.equal((await request(body)).status,400);assert.equal(created,0);
 assert.equal((await request({...payload,action:'send'})).status,429);assert.equal(created,0);assert.equal(reserved,1);
 verified=true;assert.equal((await request(body)).status,200);assert.equal(created,1);assert.equal(completed,1);
 accounts=[{email:'test.client@clients.magallanes.invalid'}];assert.equal((await request({...payload,action:'send'})).status,409);assert.equal(reserved,1);
 accounts=[{phone:'639123456789'}];assert.equal((await request({...payload,action:'send'})).status,409);assert.equal(reserved,1);
 assert.equal((await request(body,'https://other.test')).status,403);assert.equal(created,1);
 }finally{if(oldKey===undefined)delete process.env.SUPABASE_AUTH_ADMIN_KEY;else process.env.SUPABASE_AUTH_ADMIN_KEY=oldKey;}
});


test('verified profile completion handles Auth metadata applied after INSERT and never duplicates profiles or notifications',async()=>{
 const helper=compile(await readFile(new URL('../lib/verified-client-profile.ts',import.meta.url),'utf8'));
 const user={id:'verified-client',phone:'639123456789',phone_confirmed_at:'2026-11-14T00:00:00Z',app_metadata:{registration_source:'client_registration',contact_verified:true,verified_phone:'+639123456789'},user_metadata:{full_name:'Test Client',contact_number:'+639000000000'}};
 let hasProfile=false,notes=0,profileWrites=0,fail=false;
 const db={from:table=>table==='profiles'?{
  upsert:(row,options)=>{profileWrites++;assert.deepEqual(options,{onConflict:'id',ignoreDuplicates:true});assert.equal(row.contact_number,'+639123456789');assert.equal(row.role,'client');return {select:async()=>{if(fail)return {error:{code:'failed'}};const data=hasProfile?[]:[{id:user.id}];hasProfile=true;return {data,error:null};}};},
  select:()=>({eq:async()=>({data:[{id:'admin'}],error:null})})
 }:{insert:async rows=>{notes+=rows.length;assert.equal(rows[0].title,'New client registered');return {error:null};}}};
 await assert.rejects(()=>helper.ensureVerifiedClientProfile(db,{...user,app_metadata:{}}));
 await assert.rejects(()=>helper.ensureVerifiedClientProfile(db,{...user,phone:'639000000000'}));
 assert.equal(profileWrites,0);
 assert.equal((await helper.ensureVerifiedClientProfile(db,user)).created,true);assert.equal(notes,1);
 assert.equal((await helper.ensureVerifiedClientProfile(db,user)).created,false);assert.equal(notes,1);
 fail=true;await assert.rejects(()=>helper.ensureVerifiedClientProfile(db,user));assert.equal(notes,1);
});
