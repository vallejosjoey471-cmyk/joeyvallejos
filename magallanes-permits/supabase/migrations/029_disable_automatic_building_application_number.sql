-- Stop assigning automatic applicant numbers to new Building Permit records.
-- Keep numbers on historical applications intact for display and reference.
drop trigger if exists assign_building_application_number on public.applications;

-- Keep the RPC signature for older deployed clients, but do not allocate numbers.
create or replace function public.reserve_building_application_number(draft_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or public.my_role() is distinct from 'client' then raise exception 'Client account required'; end if;
 return jsonb_build_object('id',null,'application_number',null,'application_id',null);
end $$;
revoke all on function public.reserve_building_application_number(uuid) from public,anon;
grant execute on function public.reserve_building_application_number(uuid) to authenticated;

-- Preserve normal validation, routing, notification, and audit behavior while
-- removing the reservation requirement from application submission.
create or replace function public.create_application(payload jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or public.my_role() is distinct from 'client' then raise exception 'Client account required'; end if;
 payload:=jsonb_set(payload,'{project}',coalesce(payload->'project','{}'::jsonb)-'__number_reservation_id');
 return public.create_application_without_number_reservation(payload-'application_number_reservation_id');
end $$;
revoke all on function public.create_application(jsonb) from public,anon;
grant execute on function public.create_application(jsonb) to authenticated;
