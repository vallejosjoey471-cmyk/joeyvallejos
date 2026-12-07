-- Allow the Engineering Office to complete the structured application form
-- while an application is routed for technical review. Uploaded source files
-- remain unchanged; these fields power the portal's printable form.
create or replace function public.engineering_update_application_form(
 app_id uuid,
 applicant_data jsonb,
 project_data jsonb,
 property_data jsonb
) returns void
language plpgsql security definer set search_path='' as $$
declare current_application public.applications;
begin
 if public.my_role() is distinct from 'engineering' then
  raise exception 'Engineering account required';
 end if;
 select * into current_application from public.applications where id=app_id for update;
 if not found or not current_application.engineering_routed or current_application.status not in ('Submitted','Pending Engineering Review','Under Engineering Evaluation','Resubmitted','For Revision') then
  raise exception 'This application is not open for Engineering form updates';
 end if;
 if jsonb_typeof(applicant_data) is distinct from 'object' or jsonb_typeof(project_data) is distinct from 'object' or jsonb_typeof(property_data) is distinct from 'object' then
  raise exception 'Application form sections must be objects';
 end if;
 update public.applications set
  applicant=applicant_data,
  project=project_data,
  property=property_data,
  updated_at=now()
 where id=app_id;
 perform public.audit(app_id,'Engineering updated application form',jsonb_build_object('status',current_application.status));
end $$;
revoke execute on function public.engineering_update_application_form(uuid,jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.engineering_update_application_form(uuid,jsonb,jsonb,jsonb) to authenticated;
