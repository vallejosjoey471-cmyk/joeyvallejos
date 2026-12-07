-- Clients may submit an application with only their full name and address.
-- Engineering completes the project and property details during review.
create or replace function public.create_application_without_number_reservation(payload jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare aid uuid; permit_type text; floors text; floor_area text; estimated_cost text;
begin
 if public.my_role() is distinct from 'client' then raise exception 'Client account required'; end if;
 if jsonb_typeof(payload->'applicant') is distinct from 'object' then raise exception 'Missing applicant details'; end if;
 if jsonb_typeof(payload->'project') is distinct from 'object' then raise exception 'Missing project details'; end if;
 if jsonb_typeof(payload->'property') is distinct from 'object' then raise exception 'Missing property details'; end if;
 if length(trim(coalesce(payload->'applicant'->>'full_name','')))=0 then raise exception 'Applicant full name is required'; end if;
 if length(trim(coalesce(payload->'applicant'->>'address','')))=0 then raise exception 'Applicant address is required'; end if;

 permit_type:=coalesce(payload->'project'->>'permit_type','Building Permit');
 if permit_type not in ('Building Permit','Occupancy Permit') then raise exception 'Invalid permit type'; end if;

 floors:=nullif(trim(payload->'project'->>'floors'),'');
 floor_area:=nullif(trim(payload->'project'->>'floor_area'),'');
 estimated_cost:=nullif(trim(payload->'project'->>'estimated_cost'),'');
 if floors is not null and (floors !~ '^[1-9][0-9]{0,3}$') then raise exception 'Invalid project quantities'; end if;
 if floor_area is not null then
  if floor_area !~ '^[0-9]+([.][0-9]+)?$' or floor_area::numeric<=0 then raise exception 'Invalid project quantities'; end if;
 end if;
 if estimated_cost is not null then
  if estimated_cost !~ '^[0-9]+([.][0-9]+)?$' then raise exception 'Invalid project quantities'; end if;
 end if;

 insert into public.applications(applicant_id,applicant,project,property,status,current_office,engineering_routed,submitted_at)
 values(auth.uid(),payload->'applicant',payload->'project',payload->'property','Pending Engineering Review','Engineering Office',true,now()) returning id into aid;
 perform public.set_status(aid,'Pending Engineering Review','Engineering Office','Submitted online. Engineering review queued automatically.');
 perform public.notify(aid,'New application','A new application requires technical review','engineering');
 perform public.audit(aid,'Application submitted');
 return aid;
end $$;
