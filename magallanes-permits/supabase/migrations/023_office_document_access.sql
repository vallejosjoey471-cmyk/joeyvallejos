begin;
-- Routing remains application-based; file and metadata access is office-specific.
create or replace function public.document_review_office(document_kind text)
returns public.app_role language sql immutable set search_path='' as $$
 select case
  when nullif(btrim(document_kind),'') is null or lower(btrim(document_kind)) in ('permit','payment_proof') then null::public.app_role
  when lower(btrim(document_kind)) in (
   'barangay clearance certificate','land title','tax declaration or deed of sale',
   'lot sketch plan','notarized contract of lease or affidavit of consent',
   'issued locational clearance'
  ) then 'mpdc'::public.app_role
  else 'engineering'::public.app_role
 end
$$;
create or replace function public.can_read_document(app_id uuid,document_kind text)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(public.can_access(app_id) and (
  public.my_role()='admin'
  or (public.my_role()='client' and exists(select 1 from public.applications a where a.id=app_id and a.applicant_id=auth.uid()))
  or (public.my_role() in ('engineering','mpdc') and public.my_role()=public.document_review_office(document_kind))
 ),false)
$$;
revoke all on function public.document_review_office(text),public.can_read_document(uuid,text) from public,anon;
grant execute on function public.document_review_office(text),public.can_read_document(uuid,text) to authenticated;

drop policy if exists related_read on public.application_documents;
create policy related_read on public.application_documents for select to authenticated
 using(public.can_read_document(application_id,kind));
drop policy if exists related_read on public.document_versions;
create policy related_read on public.document_versions for select to authenticated
 using(public.can_read_document(application_id,kind));

drop policy if exists private_document_read on storage.objects;
create policy private_document_read on storage.objects for select to authenticated using(
 (bucket_id in ('application-documents','revised-documents') and exists(
  select 1 from public.document_versions v where v.bucket=bucket_id and v.storage_path=name
  and public.can_read_document(v.application_id,v.kind)
 ))
 or (bucket_id='released-permits' and exists(
  select 1 from public.permits p where p.storage_path=name and (
   public.my_role()='admin' or (p.released_at is not null and exists(
    select 1 from public.applications a where a.id=p.application_id and a.applicant_id=auth.uid() and a.status='Released'
   ))
  )
 ))
);
-- A security-definer workflow must not bypass the new document boundary when
-- someone submits another office's document UUID directly for verification.
create or replace function public.workflow_action(app_id uuid,action text,payload jsonb default '{}') returns void
language plpgsql security definer set search_path='' as $$
declare a public.applications; begin
 select * into a from public.applications where id=app_id for update;
 if not public.can_access(app_id) then raise exception 'Access denied'; end if;
 if a.status in ('For Mayor Review','Ready for Release','Paper Released') then raise exception 'Use the paper handover action for this application'; end if;
 if action='verify_document' and not exists(
  select 1 from public.application_documents d where d.id=(payload->>'document_id')::uuid
  and d.application_id=app_id and public.can_read_document(app_id,d.kind)
 ) then raise exception 'This document is not available to your office'; end if;
 perform public.workflow_action_before_paper_flow(app_id,action,payload);
end $$;
revoke all on function public.workflow_action(uuid,text,jsonb) from public,anon;
grant execute on function public.workflow_action(uuid,text,jsonb) to authenticated;
commit;
