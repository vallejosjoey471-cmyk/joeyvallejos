-- New client submissions are created directly in the Engineering queue.
-- Remove legacy draft applications and their dependent records.
update public.application_number_reservations set application_id=null
 where application_id in (select id from public.applications where status='Draft');
delete from public.document_versions where application_id in (select id from public.applications where status='Draft');
delete from public.application_documents where application_id in (select id from public.applications where status='Draft');
delete from public.revision_requests where application_id in (select id from public.applications where status='Draft');
delete from public.evaluations where application_id in (select id from public.applications where status='Draft');
delete from public.application_status_history where application_id in (select id from public.applications where status='Draft');
delete from public.payments where application_id in (select id from public.applications where status='Draft');
delete from public.permits where application_id in (select id from public.applications where status='Draft');
delete from public.notifications where application_id in (select id from public.applications where status='Draft');
delete from public.audit_logs where application_id in (select id from public.applications where status='Draft');
delete from public.applications where status = 'Draft';

create or replace function public.create_application_without_number_reservation(payload jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare aid uuid; k text; section text; permit_type text;
begin
 if public.my_role() is distinct from 'client' then raise exception 'Client account required'; end if;
 foreach section in array array['applicant','project','property'] loop
  if jsonb_typeof(payload->section) is distinct from 'object' then raise exception 'Missing % details',section; end if;
 end loop;
 permit_type:=coalesce(payload->'project'->>'permit_type','Building Permit');
 foreach k in array array['full_name','address','contact_number'] loop
  if length(trim(coalesce(payload->'applicant'->>k,'')))=0 then raise exception 'Applicant % is required',k; end if;
 end loop;
 foreach k in array array['project_name','project_location','floors','floor_area'] loop
  if length(trim(coalesce(payload->'project'->>k,'')))=0 then raise exception 'Project % is required',k; end if;
 end loop;
 if permit_type='Building Permit' then
  foreach k in array array['email'] loop
   if length(trim(coalesce(payload->'applicant'->>k,'')))=0 then raise exception 'Applicant % is required',k; end if;
  end loop;
  foreach k in array array['construction_type','estimated_cost','description'] loop
   if length(trim(coalesce(payload->'project'->>k,'')))=0 then raise exception 'Project % is required',k; end if;
  end loop;
 elsif permit_type<>'Occupancy Permit' then raise exception 'Invalid permit type';
 end if;
 if (payload->'project'->>'floors') !~ '^[1-9][0-9]{0,3}$' or
    (payload->'project'->>'floor_area') !~ '^[0-9]+([.][0-9]+)?$' or
    (payload->'project'->>'floor_area')::numeric<=0 then raise exception 'Invalid project quantities'; end if;
 if payload->'project' ? 'estimated_cost' and coalesce(payload->'project'->>'estimated_cost','') !~ '^[0-9]+([.][0-9]+)?$' then raise exception 'Invalid project quantities'; end if;
 if coalesce(payload->'property'->>'address','')='' or coalesce(payload->'property'->>'lot_number','')='' then raise exception 'Property address and lot number required'; end if;
 insert into public.applications(applicant_id,applicant,project,property,status,current_office,engineering_routed,submitted_at)
 values(auth.uid(),payload->'applicant',payload->'project',payload->'property','Pending Engineering Review','Engineering Office',true,now()) returning id into aid;
 perform public.set_status(aid,'Pending Engineering Review','Engineering Office','Submitted online. Engineering review queued automatically.');
 perform public.notify(aid,'New application','A new application requires technical review','engineering');
 perform public.audit(aid,'Application submitted');
 return aid;
end $$;

create or replace function public.create_application(payload jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare reservation public.application_number_reservations; reservation_id uuid; aid uuid; previous public.applications;
begin
 if auth.uid() is null or public.my_role() is distinct from 'client' then raise exception 'Client account required'; end if;
 payload:=jsonb_set(payload,'{project}',coalesce(payload->'project','{}'::jsonb)-'__number_reservation_id');
 if coalesce(payload->'project'->>'permit_type','Building Permit')='Building Permit' then
  reservation_id:=nullif(payload->>'application_number_reservation_id','')::uuid;
  if reservation_id is null then reservation_id:=(public.reserve_building_application_number(gen_random_uuid())->>'id')::uuid; end if;
  select * into reservation from public.application_number_reservations r where r.id=reservation_id and r.applicant_id=auth.uid() for update;
  if not found then raise exception 'Application number reservation does not belong to this account'; end if;
  if reservation.application_id is not null then
   select * into previous from public.applications where id=reservation.application_id and applicant_id=auth.uid();
   if previous.applicant=payload->'applicant' and previous.project=payload->'project' and previous.property=payload->'property' then return previous.id; end if;
   raise exception 'This application number was already used for a submitted application';
  end if;
  payload:=jsonb_set(payload,'{project,__number_reservation_id}',to_jsonb(reservation.id::text));
 end if;
 aid:=public.create_application_without_number_reservation(payload-'application_number_reservation_id');
 if reservation_id is not null then update public.application_number_reservations set application_id=aid where id=reservation_id; end if;
 return aid;
end $$;
revoke all on function public.create_application(jsonb) from public,anon;
grant execute on function public.create_application(jsonb) to authenticated;
revoke all on function public.create_application_without_number_reservation(jsonb) from public,anon,authenticated;

create or replace function public.submit_application(app_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare a public.applications;
begin
 select * into a from public.applications where id=app_id for update;
 if a.applicant_id is distinct from auth.uid() then raise exception 'Only your own application may be submitted'; end if;
 if a.status<>'Pending Engineering Review' or not a.engineering_routed then raise exception 'Application is not awaiting Engineering review'; end if;
 if not exists(select 1 from public.document_versions where application_id=app_id and kind not in ('payment_proof','permit')) then raise exception 'Upload supporting documents before submission'; end if;
 if (select workflow_mode='parallel' from public.settings) then
  update public.applications set mpdc_routed=true where id=app_id;
  perform public.notify(app_id,'MPDC review assigned','Application ready for zoning review','mpdc');
 end if;
 perform public.audit(app_id,'Required documents submitted');
end $$;
revoke all on function public.submit_application(uuid) from public,anon;
grant execute on function public.submit_application(uuid) to authenticated;
