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
 if(file==='020_building_applicant_order.sql')continue;
 let sql=await readFile(new URL(`../supabase/migrations/${file}`,import.meta.url),'utf8');
 sql=sql.replace('create extension if not exists pgcrypto;','-- gen_random_uuid is built into test PostgreSQL');
 await db.exec(sql);console.log(`Migration OK: ${file}`);
}
for(const [name,id] of Object.entries(ids))await db.query('insert into auth.users(id,raw_user_meta_data) values($1,$2)',[id,{full_name:name}]);
const payload={applicant:{full_name:'Test Applicant',address:'Test address',contact_number:'09000000000',email:'test@example.test'},project:{project_name:'Test residence',project_location:'Test location',permit_type:'Building Permit',construction_type:'New',occupancy_type:'Residential',floors:1,floor_area:100,estimated_cost:100000,description:'Synthetic test'},property:{address:'Test lot',lot_number:'1'}};
const save=data=>scalar('select public.create_application($1) as value',[data]);
const reserve=()=>scalar('select public.reserve_building_application_number($1) as value',[crypto.randomUUID()]);
await as('client');const firstApp=await save(payload);const duplicateApp=await save(payload);
await as('official');const earlierApp=await save(payload);
await as('other');const occupancy=await save({...payload,project:{...payload.project,permit_type:'Occupancy Permit'}});
await db.exec('reset role');
await db.query("update public.applications set created_at='2026-11-01T00:00:00Z' where id=$1",[firstApp]);
await db.query("update public.applications set created_at='2026-11-04T00:00:00Z' where id=$1",[duplicateApp]);
await db.query("update public.applications set created_at='2026-10-01T00:00:00Z' where id=$1",[earlierApp]);
await db.query("update public.applications set created_at='2026-09-01T00:00:00Z' where id=$1",[occupancy]);
const migration=await readFile(new URL('../supabase/migrations/020_building_applicant_order.sql',import.meta.url),'utf8');
await db.exec(migration);
const number=app=>scalar('select application_number as value from public.applications where id=$1',[app]);
assert.equal(await number(earlierApp),'2026-10-001');
assert.equal(await number(firstApp),'2026-11-002');
assert.equal(await number(duplicateApp),'2026-11-002');
assert.equal(await number(occupancy),null);
assert.equal(await scalar('select last_number as value from public.building_applicant_counter'),2);
assert.equal(await scalar('select count(*)::int as value from public.building_applicants'),2); // Six registered accounts, only two building applicants.
await as('client');const original=await reserve();assert.equal(original.application_number,'2026-11-002');
assert.equal((await reserve()).application_number,original.application_number);
assert.equal(await scalar('select count(*)::int as value from public.building_applicants'),1);
await denied('select public.ensure_building_applicant_number($1,now())',[ids.other]);
await denied('update public.building_applicant_counter set last_number=100');
await as('other');assert.equal((await reserve()).application_number.split('-').at(-1),'003'); // Occupancy did not allocate a number.
for(let n=4;n<=11;n++){
 const id=crypto.randomUUID();ids['applicant'+n]=id;
 await db.exec('reset role');await db.query('insert into auth.users(id,raw_user_meta_data) values($1,$2)',[id,{full_name:'Applicant '+n}]);
 assert.equal(await scalar('select last_number as value from public.building_applicant_counter'),n-1); // Registration does not increment.
 await as('applicant'+n);const assigned=await reserve();
 assert.equal(assigned.application_number.split('-').at(-1),String(n).padStart(3,'0'));
 assert.deepEqual(await reserve(),assigned);
}
await db.exec('reset role');const beforeFailure=await scalar('select last_number as value from public.building_applicant_counter');
ids.failed=crypto.randomUUID();await db.query('insert into auth.users(id,raw_user_meta_data) values($1,$2)',[ids.failed,{full_name:'Failed insert'}]);
const reference=await scalar('select reference_number as value from public.applications where id=$1',[firstApp]);
await denied('insert into public.applications(reference_number,applicant_id,applicant,project,property) values($1,$2,$3,$4,$5)',[reference,ids.failed,payload.applicant,payload.project,payload.property]);
assert.equal(await scalar('select last_number as value from public.building_applicant_counter'),beforeFailure);
assert.equal(await scalar('select count(*)::int as value from public.building_applicants where applicant_id=$1',[ids.failed]),0);
await as('failed');assert.equal((await reserve()).application_number.split('-').at(-1),'012');
await db.exec('reset role');await db.exec(migration);
await db.exec(await readFile(new URL('../.tmp/enable-application-number-reservations.sql',import.meta.url),'utf8'));
assert.equal(await scalar('select last_number as value from public.building_applicant_counter'),12);
await as('client');assert.equal((await reserve()).application_number,'2026-11-002');
console.log('PASS: distinct building applicants only, chronological first-application backfill, duplicate records share applicant number, Occupancy excluded, registration excluded, stable refresh/retry, exact 010/011 applicant order, failed transaction rollback, permissions and migration reapply.');
await db.close();