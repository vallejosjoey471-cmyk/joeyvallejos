-- Engineering supplies the project name after the client submits the permit details.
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
 foreach k in array array['project_location','floors','floor_area'] loop
  if length(trim(coalesce(payload->'project'->>k,'')))=0 then raise exception 'Project % is required',k; end if;
 end loop;
 if permit_type='Building Permit' then
  if length(trim(coalesce(payload->'applicant'->>'email','')))=0 then raise exception 'Applicant email is required'; end if;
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
