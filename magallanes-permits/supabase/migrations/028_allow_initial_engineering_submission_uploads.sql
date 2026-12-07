-- New applications enter the Engineering queue before the selected pictures
-- are uploaded. Permit the owner to upload those initial files in that state.
drop policy if exists document_upload on storage.objects;
create policy document_upload on storage.objects for insert to authenticated with check(
 exists(select 1 from public.applications a where a.id=public.path_application(name) and (
  (a.applicant_id=auth.uid() and ((bucket_id='application-documents' and a.status in ('Draft','For Payment','Pending Engineering Review')) or (bucket_id='revised-documents' and a.status='For Revision')))
  or (public.my_role()='admin' and bucket_id='released-permits' and a.status='Approved')
 ))
);

create or replace function public.register_document(app_id uuid,kind text,bucket text,storage_path text,file_name text,file_size bigint,revision_id uuid default null) returns uuid language plpgsql security definer set search_path='' as $$
declare a public.applications; doc uuid; vid uuid; n integer; expected_bucket text; begin
 select * into a from public.applications where id=app_id for update;
 if not public.can_access(app_id) then raise exception 'Access denied'; end if;
 if kind='permit' then
  if public.my_role()<>'admin' or a.status<>'Approved' or bucket<>'released-permits' then raise exception 'Approved application required'; end if;
  insert into public.permits(application_id,reference_number,storage_path,approved_at) values(app_id,a.reference_number,storage_path,(select max(created_at) from public.application_status_history where application_id=app_id and status='Approved')) returning id into vid;
 else
  if a.applicant_id<>auth.uid() then raise exception 'Only applicant may upload supporting documents'; end if;
  if kind='payment_proof' then
   if a.status<>'For Payment' then raise exception 'Payment assessment required'; end if;
   expected_bucket:='application-documents';
  else
   if a.status not in ('Draft','Pending Engineering Review','For Revision') then raise exception 'Documents are locked'; end if;
   if a.status='For Revision' and not exists(select 1 from public.revision_requests r where r.id=revision_id and r.application_id=app_id and r.resolved_at is null) then raise exception 'Link the upload to an open revision'; end if;
   expected_bucket:=case when a.status='For Revision' then 'revised-documents' else 'application-documents' end;
  end if;
  if bucket<>expected_bucket then raise exception 'Invalid document bucket'; end if;
  insert into public.application_documents(application_id,kind) values(app_id,kind) on conflict on constraint application_documents_application_id_kind_key do update set verified=false,updated_at=now() returning id into doc;
  select coalesce(max(version),0)+1 into n from public.document_versions where document_id=doc;
  insert into public.document_versions(application_id,document_id,kind,bucket,storage_path,file_name,file_size,version,uploaded_by,revision_id) values(app_id,doc,kind,bucket,storage_path,file_name,file_size,n,auth.uid(),revision_id) returning id into vid;
 end if;
 if storage_path not like app_id::text||'/%' or not exists(select 1 from storage.objects o where o.bucket_id=bucket and o.name=storage_path and o.owner_id=auth.uid()::text) then raise exception 'Uploaded storage object not found'; end if;
 perform public.audit(app_id,'Document uploaded',jsonb_build_object('kind',kind,'file',file_name)); return vid;
end $$;
