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