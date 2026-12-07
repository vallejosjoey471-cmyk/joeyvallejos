import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const db=new PGlite();
try{
 await db.exec(`create role anon;create role authenticated;create table public.applications(id uuid primary key default gen_random_uuid(),reference_number text unique not null,project jsonb not null,created_at timestamptz not null default now());`);
 await db.exec(`insert into public.applications(reference_number,project,created_at) values ('BP-LATER','{"permit_type":"Building Permit"}','2026-11-02T00:00:00Z'),('OP-EXISTING','{"permit_type":"Occupancy Permit"}','2026-10-01T00:00:00Z'),('BP-EARLIER','{"permit_type":"Building Permit"}','2026-10-02T00:00:00Z');`);
 const sql=await readFile(new URL('../supabase/migrations/018_building_application_number.sql',import.meta.url),'utf8');
 await db.exec(sql);
 const get=async ref=>(await db.query('select application_number from public.applications where reference_number=$1',[ref])).rows[0]?.application_number;
 assert.equal(await get('BP-EARLIER'),'2026-10-001');
 assert.equal(await get('BP-LATER'),'2026-11-002');
 assert.equal(await get('OP-EXISTING'),null);
 async function insert(ref,date,number=null,type='Building Permit'){
  return (await db.query('insert into public.applications(reference_number,project,created_at,application_number) values($1,$2,$3,$4) returning application_number',[ref,{permit_type:type},date,number])).rows[0].application_number;
 }
 assert.equal(await insert('BP-DECEMBER','2026-11-30T16:10:00Z'),'2026-12-003');
 assert.equal(await insert('BP-JANUARY','2026-12-31T16:10:00Z'),'2027-01-004');
 assert.equal(await insert('OP-NEW','2027-01-01T00:00:00Z',null,'Occupancy Permit'),null);
 assert.equal(await insert('BP-FORGED','2027-01-01T00:00:00Z','9999-99-999'),'2027-01-005');
 await db.query("update public.applications set application_number='edited',created_at='2030-03-01T00:00:00Z' where reference_number='BP-FORGED'");
 assert.equal(await get('BP-FORGED'),'2027-01-005');
 await db.query("delete from public.applications where reference_number='BP-FORGED'");
 assert.equal(await insert('BP-AFTER-DELETE','2027-01-01T00:00:00Z'),'2027-01-006');
 await db.exec(sql);
 assert.equal(await insert('BP-AFTER-REAPPLY','2027-01-01T00:00:00Z'),'2027-01-007');
 await db.exec("select setval('public.building_application_number_seq',999,true)");
 assert.equal(await insert('BP-1000','2027-01-01T00:00:00Z'),'2027-01-1000');
 await db.exec('grant usage on schema public to authenticated;grant insert,select,update on public.applications to authenticated;set role authenticated');
 await assert.rejects(db.query("select nextval('public.building_application_number_seq')"),/permission denied/);
 assert.equal(await insert('BP-CLIENT','2027-01-01T00:00:00Z','forged'),'2027-01-1001');
 await db.exec('reset role');
 const batch=await db.query(`insert into public.applications(reference_number,project,created_at) select 'BP-BATCH-'||n,'{"permit_type":"Building Permit"}'::jsonb,'2027-02-01'::timestamptz from generate_series(1,20) n returning application_number`);
 assert.equal(new Set(batch.rows.map(item=>item.application_number)).size,20);
 assert.ok(batch.rows.every(item=>/^2027-02-10\d{2}$/.test(item.application_number)));
 console.log('PASS: chronological backfill, Manila date boundary, continuous month/year sequence, occupancy exclusion, forged input ignored, immutable number, deletion safety, migration reapply, 1000+ numbers, sequence permissions and unique batch allocation.');
}finally{await db.close();}