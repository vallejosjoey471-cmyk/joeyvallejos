-- Allow optional building application fields; preserve occupancy validation and number reservations.
create or replace function public.create_application_without_number_reservation(payload jsonb) returns uuid language plpgsql security definer set search_path='' as $$ declare aid uuid; k text; section text; begin
 if public.my_role() is distinct from 'client' then raise exception 'Client account required'; end if;
 foreach section in array array['applicant','project','property'] loop if jsonb_typeof(payload->section) is distinct from 'object' then raise exception 'Missing % details',section; end if; end loop;
 if coalesce(payload->'project'->>'permit_type','Building Permit')='Building Permit' then
  insert into public.applications(applicant_id,applicant,project,property) values(auth.uid(),payload->'applicant',payload->'project',payload->'property') returning id into aid;
  perform public.set_status(aid,'Draft','Client','Application created');
  return aid;
 end if;
 foreach k in array array['full_name','address','contact_number'] loop if length(trim(coalesce(payload->'applicant'->>k,'')))=0 then raise exception 'Applicant % is required',k; end if; end loop;
 foreach k in array array['project_name','project_location','occupancy_type','floors','floor_area'] loop if length(trim(coalesce(payload->'project'->>k,'')))=0 then raise exception 'Project % is required',k; end if; end loop;
 if coalesce(payload->'project'->>'permit_type','') <> 'Occupancy Permit' then
  if length(trim(coalesce(payload->'applicant'->>'email',''))) = 0 then raise exception 'Applicant email is required'; end if;
  foreach k in array array['construction_type','estimated_cost','description'] loop
   if length(trim(coalesce(payload->'project'->>k,'')))=0 then raise exception 'Project % is required',k; end if;
  end loop;
 end if;
 if payload->'project' ? 'estimated_cost' and coalesce(payload->'project'->>'estimated_cost','') !~ '^[0-9]+([.][0-9]+)?$' then raise exception 'Invalid project quantities'; end if;
 if (payload->'project'->>'floors') !~ '^[1-9][0-9]{0,3}$' or (payload->'project'->>'floor_area') !~ '^[0-9]+([.][0-9]+)?$' or (payload->'project'->>'floor_area')::numeric<=0 then raise exception 'Invalid project quantities'; end if;
 if coalesce(payload->'property'->>'address','')='' or coalesce(payload->'property'->>'lot_number','')='' then raise exception 'Property address and lot number required'; end if;
 insert into public.applications(applicant_id,applicant,project,property) values(auth.uid(),payload->'applicant',payload->'project',payload->'property') returning id into aid; perform public.set_status(aid,'Draft','Client','Application created'); return aid; end $$;

revoke all on function public.create_application_without_number_reservation(jsonb) from public,anon,authenticated;
