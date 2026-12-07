-- No direct writes to workflow records: all changes go through checked RPCs.
do $$ declare t text; begin foreach t in array array['roles','profiles','settings','applications','application_documents','document_versions','evaluations','revision_requests','application_status_history','payments','permits','notifications','audit_logs'] loop execute format('alter table public.%I enable row level security',t); execute format('revoke all on public.%I from anon, authenticated',t); execute format('grant select on public.%I to authenticated',t); end loop; end $$;
create policy roles_read on public.roles for select to authenticated using(true);
create policy profile_read on public.profiles for select to authenticated using(id=auth.uid() or public.my_role()='admin');
create policy settings_read on public.settings for select to authenticated using(true);
create policy application_read on public.applications for select to authenticated using(public.can_access(id));
do $$ declare t text; begin foreach t in array array['application_documents','document_versions','evaluations','revision_requests','application_status_history','payments'] loop execute format('create policy related_read on public.%I for select to authenticated using(public.can_access(application_id))',t); end loop; end $$;
create policy permit_read on public.permits for select to authenticated using(public.my_role()='admin' or (released_at is not null and exists(select 1 from public.applications a where a.id=application_id and a.applicant_id=auth.uid() and a.status='Released')));
create policy notification_read on public.notifications for select to authenticated using(user_id=auth.uid());
grant update(read_at) on public.notifications to authenticated;
create policy notification_mark on public.notifications for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy audit_read on public.audit_logs for select to authenticated using(public.my_role()='admin');
grant select on public.engineering_evaluations,public.mpdc_evaluations to authenticated;
revoke execute on all functions in schema public from public,anon,authenticated;
grant execute on function public.my_role(),public.can_access(uuid),public.create_application(jsonb),public.submit_application(uuid),public.workflow_action(uuid,text,jsonb),public.register_document(uuid,text,text,text,text,bigint,uuid),public.update_profile(text,text),public.update_staff(uuid,public.app_role,boolean),public.update_settings(text),public.log_session(text) to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('application-documents','application-documents',false,20971520,array['application/pdf']),('revised-documents','revised-documents',false,20971520,array['application/pdf']),('released-permits','released-permits',false,20971520,array['application/pdf']);
-- UUID parsing is guarded by a regex to reject unrelated object paths safely.
create function public.path_application(path text) returns uuid language sql immutable set search_path='' as $$ select case when split_part(path,'/',1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then split_part(path,'/',1)::uuid else null end $$;
grant execute on function public.path_application(text) to authenticated;
create policy private_document_read on storage.objects for select to authenticated using(
 (bucket_id in ('application-documents','revised-documents') and exists(select 1 from public.document_versions v where v.bucket=bucket_id and v.storage_path=name and public.can_access(v.application_id)))
 or (bucket_id='released-permits' and exists(select 1 from public.permits p where p.storage_path=name and (public.my_role()='admin' or (p.released_at is not null and exists(select 1 from public.applications a where a.id=p.application_id and a.applicant_id=auth.uid() and a.status='Released')))))
);
create policy document_upload on storage.objects for insert to authenticated with check(
 exists(select 1 from public.applications a where a.id=public.path_application(name) and (
 (a.applicant_id=auth.uid() and ((bucket_id='application-documents' and a.status in ('Draft','For Payment')) or (bucket_id='revised-documents' and a.status='For Revision')))
 or (public.my_role()='admin' and bucket_id='released-permits' and a.status='Approved')
 ))
);
-- Only unregistered objects can be removed, for failed-upload cleanup.
create policy orphan_cleanup on storage.objects for delete to authenticated using(owner_id=auth.uid()::text and bucket_id in ('application-documents','revised-documents','released-permits') and not exists(select 1 from public.document_versions v where v.bucket=bucket_id and v.storage_path=name) and not exists(select 1 from public.permits p where p.bucket=bucket_id and p.storage_path=name));
alter publication supabase_realtime add table public.notifications,public.applications,public.evaluations;
