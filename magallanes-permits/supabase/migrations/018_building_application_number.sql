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