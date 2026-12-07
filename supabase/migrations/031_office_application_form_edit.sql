-- Let the responsible reviewing office complete the structured form fields.
-- A staff member may edit only while the application is routed to their office.
create or replace function public.office_update_application_form(
 app_id uuid,
 office_role text,
 applicant_data jsonb,
 project_data jsonb,
 property_data jsonb
) returns void
language plpgsql security definer set search_path='' as $$
declare current_application public.applications;
begin
 if office_role not in ('engineering','mpdc') or public.my_role()::text is distinct from office_role then
  raise exception 'The signed-in account does not match the reviewing office';
 end if;
 select * into current_application from public.applications where id=app_id for update;
 if not found then raise exception 'Application not found'; end if;
 if office_role='engineering' and (not current_application.engineering_routed or current_application.status not in ('Submitted','Pending Engineering Review','Under Engineering Evaluation','Resubmitted','For Revision')) then
  raise exception 'This application is not open for Engineering form updates';
 end if;
 if office_role='mpdc' and (not current_application.mpdc_routed or current_application.status not in ('Pending MPDC Evaluation','Under MPDC Evaluation','For Revision')) then
  raise exception 'This application is not open for MPDC form updates';
 end if;
 if jsonb_typeof(applicant_data) is distinct from 'object' or jsonb_typeof(project_data) is distinct from 'object' or jsonb_typeof(property_data) is distinct from 'object' then
  raise exception 'Application form sections must be objects';
 end if;
 update public.applications set applicant=applicant_data,project=project_data,property=property_data,updated_at=now() where id=app_id;
 perform public.audit(app_id,office_role||' updated application form',jsonb_build_object('status',current_application.status));
end $$;
revoke execute on function public.office_update_application_form(uuid,text,jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.office_update_application_form(uuid,text,jsonb,jsonb,jsonb) to authenticated;
