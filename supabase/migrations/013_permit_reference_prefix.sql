create function public.set_application_reference_prefix() returns trigger
language plpgsql
set search_path=''
as $$
declare
 prefix text;
begin
 prefix:=case when new.project->>'permit_type'='Occupancy Permit' then 'OP' else 'BP' end;
 if new.reference_number like 'MAG-%' then
  new.reference_number:=prefix||substring(new.reference_number from 4);
 elsif tg_op='UPDATE'
  and old.project->>'permit_type' is distinct from new.project->>'permit_type'
  and new.reference_number ~ '^(BP|OP)-' then
  new.reference_number:=prefix||substring(new.reference_number from 3);
 end if;
 return new;
end
$$;

create trigger set_application_reference_prefix
before insert or update on public.applications
for each row execute function public.set_application_reference_prefix();

update public.applications
set reference_number=(case when project->>'permit_type'='Occupancy Permit' then 'OP' else 'BP' end)||substring(reference_number from 4)
where reference_number like 'MAG-%';

update public.permits p
set reference_number=a.reference_number
from public.applications a
where p.application_id=a.id
 and p.reference_number is distinct from a.reference_number;
