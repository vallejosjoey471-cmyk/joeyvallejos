import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {createRequire,Module} from 'node:module';
import ts from 'typescript';
import {PGlite} from '@electric-sql/pglite';
const require=createRequire(import.meta.url);
async function compile(file,mocks={}){
 const source=await readFile(new URL('../'+file,import.meta.url),'utf8');const m=new Module(import.meta.filename);m.filename=import.meta.filename;m.paths=Module._nodeModulePaths(process.cwd());m.require=id=>id in mocks?mocks[id]:require(id);
 m._compile(ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,import.meta.filename);return m.exports;
}
const access=await compile('lib/document-access.ts');
const requirements=await compile('lib/permit-requirements.ts');
const zoning=['Barangay Clearance Certificate','Land Title','Tax Declaration or Deed of Sale','Lot Sketch Plan','Notarized Contract of Lease or Affidavit of Consent','Issued Locational Clearance'];
const kinds=[...new Set([...requirements.supportingDocumentKinds('Building Permit'),...requirements.supportingDocumentKinds('Occupancy Permit')])];
test('client checklist remains complete while each supporting category belongs to one office',()=>{
 for(const kind of kinds){assert(access.canViewDocumentKind('client',kind));assert(access.canViewDocumentKind('admin',kind));assert.equal(access.documentReviewOffice(kind),zoning.includes(kind)?'mpdc':'engineering');assert.notEqual(access.canViewDocumentKind('engineering',kind),access.canViewDocumentKind('mpdc',kind));}
 for(const kind of ['permit','payment_proof',''])for(const role of ['engineering','mpdc'])assert.equal(access.canViewDocumentKind(role,kind),false);
 assert.equal(access.canViewDocumentKind('unknown','Building Plans'),false);
});
test('signed-URL API rejects other-office files even if an underlying query accidentally returns them',async()=>{
 for(const [role,kind,expected] of [['engineering','Land Title',404],['mpdc','Building Plans (Architectural/Civil)',404],['engineering','Building Plans (Architectural/Civil)',200],['mpdc','Lot Sketch Plan',200],['client','Land Title',200],['admin','Building Plans (Architectural/Civil)',200]]){
  let signatures=0;
  const db={auth:{getUser:async()=>({data:{user:{id:'actor'}}})},from:table=>{const query={select:()=>query,eq:()=>query,single:async()=>({data:table==='profiles'?{role}:{bucket:'application-documents',storage_path:'test/file.png',kind},error:null})};return query;},storage:{from:()=>({createSignedUrl:async()=>{signatures++;return {data:{signedUrl:'https://unit-test.invalid/file'},error:null};}})}};
  const api=await compile('app/api/documents/route.ts',{'@/lib/server':{serverSupabase:async()=>db},'@/lib/document-access':access,'@/lib/upload-format':{},'@/lib/document-copy-limit':{}});
  const {NextRequest}=require('next/server');const response=await api.GET(new NextRequest('https://app.test/api/documents?id=version-test'));
  assert.equal(response.status,expected);assert.equal(signatures,expected===200?1:0);
 }
});
test('PostgreSQL metadata, direct storage reads and verification enforce office boundaries',async t=>{
 const db=new PGlite();
 try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema storage;
 create table auth.users(id uuid primary key,raw_user_meta_data jsonb default '{}',raw_app_meta_data jsonb default '{"provisioned_by":"database_test"}');
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth,storage to authenticated;grant execute on function auth.uid() to authenticated;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,owner_id text);
 alter table storage.objects enable row level security;grant select,insert,delete on storage.objects to authenticated;
 create publication supabase_realtime;`);
 for(const file of (await readdir(new URL('../supabase/migrations/',import.meta.url))).filter(x=>x.endsWith('.sql')).sort()){
  let sql=await readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8');await db.exec(sql.replace('create extension if not exists pgcrypto;',''));
 }
 const ids={client:'00000000-0000-4000-8000-000000000001',other:'00000000-0000-4000-8000-000000000002',engineering:'00000000-0000-4000-8000-000000000003',mpdc:'00000000-0000-4000-8000-000000000004',admin:'00000000-0000-4000-8000-000000000005'};
 const scalar=async(sql,params=[])=>(await db.query(sql,params)).rows[0]?.value;
 const as=async role=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[ids[role]]);await db.exec('set role authenticated');};
 for(const [role,id] of Object.entries(ids)){
  await db.query('insert into auth.users(id,raw_user_meta_data) values($1,$2)',[id,{full_name:role}]);await db.query('update public.profiles set role=$1 where id=$2',[role==='other'?'client':role,id]);
 }
 const app=await scalar("insert into public.applications(applicant_id,applicant,project,property,status,engineering_routed,mpdc_routed) values($1,'{}','{\"permit_type\":\"Building Permit\"}','{}','Under Engineering Evaluation',true,false) returning id as value",[ids.client]);
 const files=[];
 for(const [i,kind] of [...kinds,'payment_proof'].entries()){
  const document=await scalar('insert into public.application_documents(application_id,kind) values($1,$2) returning id as value',[app,kind]);const path=app+'/'+i+'.png';
  const version=await scalar("insert into public.document_versions(application_id,document_id,kind,bucket,storage_path,file_name,file_size,version,uploaded_by) values($1,$2,$3,'application-documents',$4,'test.png',100,1,$5) returning id as value",[app,document,kind,path,ids.client]);
  await db.query("insert into storage.objects(bucket_id,name,owner_id) values('application-documents',$1,$2)",[path,ids.client]);files.push({kind,document,version,path});
 }
 await t.test('SQL and UI classification agree for every existing Building/Occupancy category',async()=>{
  for(const kind of [...kinds,'  LAND TITLE  ','Building Plans','permit','payment_proof',''])assert.equal(await scalar('select public.document_review_office($1)::text as value',[kind]),access.documentReviewOffice(kind));
 });
 await t.test('MPDC cannot read any document before its application is routed',async()=>{await as('mpdc');assert.equal(await scalar('select count(*)::int as value from public.document_versions'),0);assert.equal(await scalar('select count(*)::int as value from storage.objects'),0);});
 await db.exec('reset role');await db.query('update public.applications set mpdc_routed=true where id=$1',[app]);
 await t.test('metadata and direct Storage reads show only the assigned office categories',async()=>{
  for(const role of ['engineering','mpdc','client','admin','other']){
   await as(role);const allowed=files.filter(f=>role!=='other'&&access.canViewDocumentKind(role,f.kind));
   const records=await db.query('select kind from public.application_documents order by kind');assert.deepEqual(records.rows.map(x=>x.kind),allowed.map(x=>x.kind).sort());
   const versions=await db.query('select id from public.document_versions');assert.deepEqual(new Set(versions.rows.map(x=>x.id)),new Set(allowed.map(x=>x.version)));
   const objects=await db.query('select name from storage.objects');assert.deepEqual(new Set(objects.rows.map(x=>x.name)),new Set(allowed.map(x=>x.path)));
  }
 });
 await t.test('guessed document UUIDs/paths and verification RPC cannot bypass the boundary',async()=>{
  const technical=files.find(f=>f.kind==='Building Plans (Architectural/Civil)');const land=files.find(f=>f.kind==='Land Title');
  await as('engineering');assert.equal(await scalar('select count(*)::int as value from public.document_versions where id=$1',[land.version]),0);assert.equal(await scalar('select count(*)::int as value from storage.objects where name=$1',[land.path]),0);
  await assert.rejects(()=>db.query("select public.workflow_action($1,'verify_document',$2)",[app,{document_id:land.document,verified:true}]));
  await db.query("select public.workflow_action($1,'verify_document',$2)",[app,{document_id:technical.document,verified:true}]);assert.equal(await scalar('select verified as value from public.application_documents where id=$1',[technical.document]),true);
  await as('mpdc');assert.equal(await scalar('select count(*)::int as value from public.document_versions where id=$1',[technical.version]),0);await assert.rejects(()=>db.query("select public.workflow_action($1,'verify_document',$2)",[app,{document_id:land.document,verified:true}]));
 });
 await t.test('changing routing access cannot be bypassed using the matching document category',async()=>{await db.exec('reset role');await db.query('update public.applications set mpdc_routed=false where id=$1',[app]);await as('mpdc');assert.equal(await scalar('select public.can_read_document($1,$2) as value',[app,'Land Title']),false);});
 await t.test('migration replay is safe and preserves every existing document',async()=>{await db.exec('reset role');await db.exec(await readFile(new URL('../supabase/migrations/023_office_document_access.sql',import.meta.url),'utf8'));assert.equal(await scalar('select count(*)::int as value from public.document_versions'),files.length);});
 }finally{await db.close();}
});
