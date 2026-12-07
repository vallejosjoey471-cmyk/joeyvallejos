import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
process.on('uncaughtException',e=>{console.error(e.message,e.internalQuery||'',e.where||'');process.exit(1);});
const db=new PGlite();
let checks=0;
const ids={client:'00000000-0000-4000-8000-000000000001',other:'00000000-0000-4000-8000-000000000002',engineering:'00000000-0000-4000-8000-000000000003',mpdc:'00000000-0000-4000-8000-000000000004',admin:'00000000-0000-4000-8000-000000000005',official:'00000000-0000-4000-8000-000000000006'};
async function as(who){await db.exec(`reset role; select set_config('request.jwt.claim.sub','${ids[who]}',false); set role authenticated;`);}
async function scalar(sql,params=[]){return (await db.query(sql,params)).rows[0]?.value;}
async function denied(sql,params=[]){let failed=false;try{await db.query(sql,params);}catch{failed=true;}assert(failed,`Expected denial: ${sql}`);checks++;}
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create schema storage;
create table auth.users(id uuid primary key,raw_user_meta_data jsonb default '{}',raw_app_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth,storage to authenticated;grant execute on function auth.uid() to authenticated;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,owner_id text);
alter table storage.objects enable row level security;grant select,insert,delete on storage.objects to authenticated;
create publication supabase_realtime;`);
for(const file of (await readdir(new URL('../supabase/migrations/',import.meta.url))).sort()){
 let sql=await readFile(new URL(`../supabase/migrations/${file}`,import.meta.url),'utf8');
 sql=sql.replace('create extension if not exists pgcrypto;','-- gen_random_uuid is built into test PostgreSQL');
 await db.exec(sql);console.log(`Migration OK: ${file}`);
}
for(const [role,id] of Object.entries(ids))await db.query('insert into auth.users(id,raw_user_meta_data) values($1,$2)',[id,{full_name:role}]);
await db.exec(`update public.profiles set role='engineering' where id='${ids.engineering}'`);
const payload={applicant:{full_name:'Test Applicant',address:'Test address',contact_number:'09000000000',email:'test@example.test'},project:{project_name:'Test residence',project_location:'Test location',permit_type:'Building Permit',construction_type:'New',occupancy_type:'Residential',floors:1,floor_area:100,estimated_cost:100000,description:'Synthetic test'},property:{address:'Test lot',lot_number:'1'}};
const reserve=key=>scalar('select public.reserve_building_application_number($1) as value',[key]);
const save=data=>scalar('select public.create_application($1) as value',[data]);
await as('client');
const draftKey=crypto.randomUUID();
const first=await reserve(draftKey);
assert.match(first.application_number,/^\d{4}-\d{2}-\d{3,}$/);
assert.equal(first.application_id,null);
assert.deepEqual(await reserve(draftKey),first);
assert.deepEqual(await reserve(crypto.randomUUID()),first); // Lost browser storage reuses the unfinished draft.
assert.equal(await scalar('select count(*)::int as value from public.applications'),0); // No incomplete permit records.
await denied('insert into public.application_number_reservations(applicant_id,draft_key,application_number) values(auth.uid(),$1,$2)',[crypto.randomUUID(),'forged']);
await denied('select public.create_application_without_number_reservation($1)',[payload]);
await denied('select public.create_application($1)',[{...payload,applicant:{}}]);
assert.equal((await reserve(draftKey)).id,first.id);
await as('other');
assert.equal(await scalar('select count(*)::int as value from public.application_number_reservations'),0);
await denied('select public.create_application($1)',[{...payload,application_number_reservation_id:first.id}]);
const second=await reserve(crypto.randomUUID());
assert.notEqual(second.application_number,first.application_number);
await as('engineering');await denied('select public.reserve_building_application_number($1)',[crypto.randomUUID()]);
await as('client');
const saving={...payload,application_number_reservation_id:first.id};
const app=await save(saving);
assert.equal(await scalar('select application_number as value from public.applications where id=$1',[app]),first.application_number);
assert.equal(await scalar("select project ? '__number_reservation_id' as value from public.applications where id=$1",[app]),false);
assert.equal(await save(saving),app); // Lost response/retry does not create another application.
assert.equal(await scalar('select count(*)::int as value from public.applications'),1);
await denied('select public.create_application($1)',[{...saving,project:{...payload.project,project_name:'Different project'}}]);
assert.equal((await reserve(draftKey)).application_id,app);
const next=await reserve(crypto.randomUUID());
assert.equal(next.id,first.id);
assert.equal(next.application_number,first.application_number);
const third=await save({...payload,application_number_reservation_id:next.id,project:{...payload.project,__number_reservation_id:second.id}});
assert.equal(await scalar('select application_number as value from public.applications where id=$1',[third]),next.application_number); // Internal marker cannot hijack another client's number.
const legacy=await save(payload); // Backwards-compatible client without explicit reservation.
assert.ok(await scalar('select application_number as value from public.applications where id=$1',[legacy]));
const beforeOccupancy=await scalar('select count(*)::int as value from public.application_number_reservations');
const occupancy=await save({...payload,project:{...payload.project,permit_type:'Occupancy Permit'}});
assert.equal(await scalar('select application_number as value from public.applications where id=$1',[occupancy]),null);
assert.equal(await scalar('select count(*)::int as value from public.application_number_reservations'),beforeOccupancy);
await db.exec('reset role');
await db.exec(await readFile(new URL('../supabase/migrations/020_building_applicant_order.sql',import.meta.url),'utf8'));
await as('client');
assert.equal(await save(saving),app); // Reapplying the migration preserves reservations and retry behavior.
await db.exec("reset role;select set_config('request.jwt.claim.sub','',false);set role authenticated;");
await denied('select public.reserve_building_application_number($1)',[crypto.randomUUID()]);
console.log('PASS: early allocation, refresh/retry stability, unfinished-draft recovery, per-client privacy, ownership checks, validation, atomic consumption, duplicate-save protection, legacy clients, Occupancy exclusion and migration reapply.');
await db.close();