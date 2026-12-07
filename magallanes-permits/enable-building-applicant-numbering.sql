begin;
-- Building application numbers are assigned by PostgreSQL, with a continuous
-- sequence that does not reset when the Philippine calendar month changes.
create sequence if not exists public.building_application_number_seq;
revoke all on sequence public.building_application_number_seq from public,anon,authenticated;

alter table public.applications add column if not exists application_number text unique;

create or replace function public.assign_building_application_number() returns trigger
language plpgsql security definer set search_path='' as $$
declare serial_number text;
begin
 if tg_op='UPDATE' and old.application_number is not null then
  new.application_number:=old.application_number;
  return new;
 end if;
 if coalesce(new.project->>'permit_type','Building Permit')='Building Permit' then
  serial_number:=nextval('public.building_application_number_seq')::text;
  new.application_number:=to_char(new.created_at at time zone 'Asia/Manila','YYYY-MM')||'-'||lpad(serial_number,greatest(3,length(serial_number)),'0');
 else
  new.application_number:=null;
 end if;
 return new;
end $$;
revoke all on function public.assign_building_application_number() from public,anon,authenticated;

-- Keep every existing reference number and tracking link. Populate the new
-- application number in chronological order for existing building applications.
do $$
declare application_record record; serial_number text;
begin
 for application_record in
  select id,created_at from public.applications
  where application_number is null
   and coalesce(project->>'permit_type','Building Permit')='Building Permit'
  order by created_at,id
 loop
  serial_number:=nextval('public.building_application_number_seq')::text;
  update public.applications
   set application_number=to_char(application_record.created_at at time zone 'Asia/Manila','YYYY-MM')||'-'||lpad(serial_number,greatest(3,length(serial_number)),'0')
   where id=application_record.id;
 end loop;
end $$;

drop trigger if exists assign_building_application_number on public.applications;
create trigger assign_building_application_number
 before insert or update on public.applications
 for each row execute function public.assign_building_application_number();
-- A reservation exists before the applicant starts filling out the building form.
-- Reuses 018's global sequence, so months and years never reset the counter.
create table if not exists public.application_number_reservations(
 id uuid primary key default gen_random_uuid(),
 applicant_id uuid not null references public.profiles(id),
 draft_key uuid not null,
 application_number text not null unique,
 assigned_at timestamptz not null default now(),
 application_id uuid unique references public.applications(id),
 unique(applicant_id,draft_key)
);
create unique index if not exists one_open_number_per_client
 on public.application_number_reservations(applicant_id) where application_id is null;
alter table public.application_number_reservations enable row level security;
revoke all on public.application_number_reservations from public,anon,authenticated;
grant select on public.application_number_reservations to authenticated;
drop policy if exists own_number_reservations on public.application_number_reservations;
create policy own_number_reservations on public.application_number_reservations
 for select to authenticated using(applicant_id=auth.uid());

create or replace function public.reserve_building_application_number(draft_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare reservation public.application_number_reservations; serial_number text;
begin
 if auth.uid() is null or public.my_role() is distinct from 'client' then raise exception 'Client account required'; end if;
 if draft_key is null then raise exception 'Draft key is required'; end if;
 -- Serialize requests for this client, including simultaneous refreshes/tabs.
 perform 1 from public.profiles where id=auth.uid() for update;
 select * into reservation from public.application_number_reservations r
 where r.applicant_id=auth.uid() and (r.draft_key=reserve_building_application_number.draft_key or r.application_id is null)
 order by (r.draft_key=reserve_building_application_number.draft_key) desc limit 1;
 if not found then
  serial_number:=nextval('public.building_application_number_seq')::text;
  insert into public.application_number_reservations(applicant_id,draft_key,application_number)
  values(auth.uid(),draft_key,to_char(now() at time zone 'Asia/Manila','YYYY-MM')||'-'||lpad(serial_number,greatest(3,length(serial_number)),'0'))
  returning * into reservation;
 end if;
 return jsonb_build_object('id',reservation.id,'application_number',reservation.application_number,'application_id',reservation.application_id);
end $$;
revoke all on function public.reserve_building_application_number(uuid) from public,anon;
grant execute on function public.reserve_building_application_number(uuid) to authenticated;

create or replace function public.assign_building_application_number() returns trigger
language plpgsql security definer set search_path='' as $$
declare serial_number text; reserved_number text; reservation_id uuid;
begin
 if tg_op='UPDATE' and old.application_number is not null then
  new.application_number:=old.application_number;
  return new;
 end if;
 if coalesce(new.project->>'permit_type','Building Permit')='Building Permit' then
  reservation_id:=nullif(new.project->>'__number_reservation_id','')::uuid;
  if reservation_id is not null then
   select r.application_number into reserved_number from public.application_number_reservations r
    where r.id=reservation_id and r.applicant_id=new.applicant_id and r.application_id is null for update;
   if not found then raise exception 'Application number reservation is unavailable'; end if;
   new.application_number:=reserved_number;
  else
   serial_number:=nextval('public.building_application_number_seq')::text;
   new.application_number:=to_char(new.created_at at time zone 'Asia/Manila','YYYY-MM')||'-'||lpad(serial_number,greatest(3,length(serial_number)),'0');
  end if;
 else new.application_number:=null;
 end if;
 new.project:=new.project-'__number_reservation_id';
 return new;
end $$;
revoke all on function public.assign_building_application_number() from public,anon,authenticated;

-- Preserve the complete existing field validation and audit behavior.
do $$ begin
 if to_regprocedure('public.create_application_without_number_reservation(jsonb)') is null then
  alter function public.create_application(jsonb) rename to create_application_without_number_reservation;
 end if;
end $$;
revoke all on function public.create_application_without_number_reservation(jsonb) from public,anon,authenticated;

create or replace function public.create_application(payload jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare reservation public.application_number_reservations; reservation_id uuid; aid uuid; previous public.applications;
begin
 if auth.uid() is null or public.my_role() is distinct from 'client' then raise exception 'Client account required'; end if;
 -- Never accept the internal marker from client-supplied JSON.
 payload:=jsonb_set(payload,'{project}',coalesce(payload->'project','{}'::jsonb)-'__number_reservation_id');
 if coalesce(payload->'project'->>'permit_type','Building Permit')='Building Permit' then
  reservation_id:=nullif(payload->>'application_number_reservation_id','')::uuid;
  if reservation_id is null then
   -- Older clients still receive an assigned number through the same allocator.
   reservation_id:=(public.reserve_building_application_number(gen_random_uuid())->>'id')::uuid;
  end if;
  select * into reservation from public.application_number_reservations r
   where r.id=reservation_id and r.applicant_id=auth.uid() for update;
  if not found then raise exception 'Application number reservation does not belong to this account'; end if;
  if reservation.application_id is not null then
   select * into previous from public.applications where id=reservation.application_id and applicant_id=auth.uid();
   if previous.applicant=payload->'applicant' and previous.project=payload->'project' and previous.property=payload->'property' then return previous.id; end if;
   raise exception 'This application number was already used for a saved application';
  end if;
  payload:=jsonb_set(payload,'{project,__number_reservation_id}',to_jsonb(reservation.id::text));
 end if;
 aid:=public.create_application_without_number_reservation(payload-'application_number_reservation_id');
 if reservation_id is not null then
  update public.application_number_reservations set application_id=aid where id=reservation_id;
 end if;
 return aid;
end $$;
revoke all on function public.create_application(jsonb) from public,anon;
grant execute on function public.create_application(jsonb) to authenticated;
-- Applicant order counts distinct clients starting a Building Permit application.
-- Registration and Occupancy Permit never allocate an applicant number.
create table if not exists public.building_applicant_counter(
 singleton boolean primary key default true check(singleton),
 last_number bigint not null default 0 check(last_number>=0)
);
insert into public.building_applicant_counter(singleton) values(true) on conflict do nothing;
create table if not exists public.building_applicants(
 applicant_id uuid primary key references public.profiles(id),
 applicant_order bigint not null unique,
 application_number text not null unique,
 started_at timestamptz not null
);
alter table public.building_applicant_counter enable row level security;
alter table public.building_applicants enable row level security;
revoke all on public.building_applicant_counter from public,anon,authenticated;
revoke all on public.building_applicants from public,anon,authenticated;
grant select on public.building_applicants to authenticated;
drop policy if exists own_building_applicant on public.building_applicants;
create policy own_building_applicant on public.building_applicants
 for select to authenticated using(applicant_id=auth.uid());
update public.building_applicant_counter set last_number=greatest(last_number,coalesce((select max(applicant_order) from public.building_applicants),0)) where singleton;

create or replace function public.ensure_building_applicant_number(target_applicant uuid,started_at timestamptz default now()) returns text
language plpgsql security definer set search_path='' as $$
declare assigned_number text; ordinal bigint; digits text;
begin
 perform 1 from public.profiles where id=target_applicant for update;
 if not found then raise exception 'Applicant account not found'; end if;
 select b.application_number into assigned_number from public.building_applicants b where b.applicant_id=target_applicant;
 if found then return assigned_number; end if;
 -- Transactional counter: failed transactions do not consume an applicant order.
 update public.building_applicant_counter set last_number=last_number+1 where singleton returning last_number into ordinal;
 digits:=ordinal::text;
 assigned_number:=to_char(started_at at time zone 'Asia/Manila','YYYY-MM')||'-'||lpad(digits,greatest(3,length(digits)),'0');
 insert into public.building_applicants(applicant_id,applicant_order,application_number,started_at)
 values(target_applicant,ordinal,assigned_number,started_at);
 return assigned_number;
end $$;
revoke all on function public.ensure_building_applicant_number(uuid,timestamptz) from public,anon,authenticated;

-- Backfill each distinct building applicant once, by their first application.
do $$ declare applicant_record record; begin
 for applicant_record in
  select applicant_id,min(started_at) as started_at from (
   select applicant_id,created_at as started_at from public.applications
    where coalesce(project->>'permit_type','Building Permit')='Building Permit'
   union all
   select applicant_id,assigned_at as started_at from public.application_number_reservations
  ) events group by applicant_id order by min(started_at),applicant_id
 loop
  perform public.ensure_building_applicant_number(applicant_record.applicant_id,applicant_record.started_at);
 end loop;
end $$;

-- Application No. identifies the building applicant. Existing unique reference
-- numbers continue to identify individual application records and tracking links.
drop trigger if exists assign_building_application_number on public.applications;
alter table public.applications drop constraint if exists applications_application_number_key;
alter table public.application_number_reservations drop constraint if exists application_number_reservations_application_number_key;
update public.applications a set application_number=b.application_number
 from public.building_applicants b where a.applicant_id=b.applicant_id
 and coalesce(a.project->>'permit_type','Building Permit')='Building Permit'
 and a.application_number is distinct from b.application_number;
update public.applications set application_number=null
 where project->>'permit_type'='Occupancy Permit' and application_number is not null;
update public.application_number_reservations r set application_number=b.application_number
 from public.building_applicants b where r.applicant_id=b.applicant_id and r.application_number is distinct from b.application_number;

create or replace function public.reserve_building_application_number(draft_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare reservation public.application_number_reservations; assigned_number text;
begin
 if auth.uid() is null or public.my_role() is distinct from 'client' then raise exception 'Client account required'; end if;
 if draft_key is null then raise exception 'Draft key is required'; end if;
 assigned_number:=public.ensure_building_applicant_number(auth.uid(),now());
 select * into reservation from public.application_number_reservations r
 where r.applicant_id=auth.uid()
 order by (r.draft_key=reserve_building_application_number.draft_key) desc,(r.application_id is null) desc,r.assigned_at,r.id limit 1;
 if not found then
  insert into public.application_number_reservations(applicant_id,draft_key,application_number)
  values(auth.uid(),draft_key,assigned_number) returning * into reservation;
 end if;
 return jsonb_build_object('id',reservation.id,'application_number',assigned_number,'application_id',reservation.application_id);
end $$;
revoke all on function public.reserve_building_application_number(uuid) from public,anon;
grant execute on function public.reserve_building_application_number(uuid) to authenticated;

create or replace function public.assign_building_application_number() returns trigger
language plpgsql security definer set search_path='' as $$
declare reservation_id uuid;
begin
 if coalesce(new.project->>'permit_type','Building Permit')='Building Permit' then
  if tg_op='UPDATE' and old.application_number is not null then
   new.application_number:=old.application_number;
  else
   reservation_id:=nullif(new.project->>'__number_reservation_id','')::uuid;
   if reservation_id is not null then
    perform 1 from public.application_number_reservations r where r.id=reservation_id and r.applicant_id=new.applicant_id and r.application_id is null for update;
    if not found then raise exception 'Application number reservation is unavailable'; end if;
   end if;
   new.application_number:=public.ensure_building_applicant_number(new.applicant_id,new.created_at);
  end if;
 else new.application_number:=null;
 end if;
 new.project:=new.project-'__number_reservation_id';
 return new;
end $$;
revoke all on function public.assign_building_application_number() from public,anon,authenticated;
create trigger assign_building_application_number before insert or update on public.applications
 for each row execute function public.assign_building_application_number();

create or replace function public.create_application(payload jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare reservation public.application_number_reservations; reservation_id uuid; aid uuid; previous public.applications;
begin
 if auth.uid() is null or public.my_role() is distinct from 'client' then raise exception 'Client account required'; end if;
 payload:=jsonb_set(payload,'{project}',coalesce(payload->'project','{}'::jsonb)-'__number_reservation_id');
 if coalesce(payload->'project'->>'permit_type','Building Permit')='Building Permit' then
  reservation_id:=nullif(payload->>'application_number_reservation_id','')::uuid;
  if reservation_id is not null then
   select * into reservation from public.application_number_reservations r where r.id=reservation_id and r.applicant_id=auth.uid() for update;
   if not found then raise exception 'Application number reservation does not belong to this account'; end if;
   if reservation.application_id is not null then
    select * into previous from public.applications where id=reservation.application_id and applicant_id=auth.uid();
    if previous.applicant=payload->'applicant' and previous.project=payload->'project' and previous.property=payload->'property' then return previous.id; end if;
    raise exception 'This applicant already has a saved building application; open it in My Applications';
   end if;
   payload:=jsonb_set(payload,'{project,__number_reservation_id}',to_jsonb(reservation.id::text));
  end if;
 end if;
 aid:=public.create_application_without_number_reservation(payload-'application_number_reservation_id');
 if reservation_id is not null then update public.application_number_reservations set application_id=aid where id=reservation_id; end if;
 return aid;
end $$;
revoke all on function public.create_application(jsonb) from public,anon;
grant execute on function public.create_application(jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
