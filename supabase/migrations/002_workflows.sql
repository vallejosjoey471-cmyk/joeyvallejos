create function public.evaluations_complete(app_id uuid) returns boolean language sql stable security definer set search_path='' as $$ select not exists(select 1 from (values ('engineering'),('mpdc')) o(office) where ((o.office='engineering' and a.engineering_required) or (o.office='mpdc' and a.mpdc_required)) and coalesce((select e.status from public.evaluations e where e.application_id=a.id and e.office=o.office order by e.created_at desc,e.id desc limit 1),'Pending') not in ('Passed','Compliant')) and not exists(select 1 from public.revision_requests r where r.application_id=a.id and r.resolved_at is null) from public.applications a where a.id=app_id $$;
create function public.workflow_action(app_id uuid,action text,payload jsonb default '{}') returns void language plpgsql security definer set search_path='' as $$
declare a public.applications; r public.app_role; s text; office text; pid uuid; revision record; begin
 select * into a from public.applications where id=app_id for update; r:=public.my_role();
 if not public.can_access(app_id) then raise exception 'Access denied'; end if;
 if a.status in ('Rejected','Released') then raise exception 'Application is closed'; end if;
 if action in ('evaluate','request_revision') then
 if r not in ('engineering','mpdc') or a.status in ('Draft','Approved') then raise exception 'Review is not permitted'; end if;
 office:=r::text;
 if action='request_revision' then
 if length(trim(coalesce(payload->>'instructions','')))<5 then raise exception 'Provide clear revision instructions'; end if;
 insert into public.revision_requests(application_id,office,instructions,requested_by) values(app_id,office,payload->>'instructions',auth.uid());
 insert into public.evaluations(application_id,office,status,comments,evaluator_id) values(app_id,office,'For Revision',payload->>'instructions',auth.uid());
 perform public.set_status(app_id,'For Revision',case when r='engineering' then 'Engineering Office' else 'MPDC' end,payload->>'instructions');
 else
 s:=payload->>'status';
 if (r='engineering' and s not in ('Pending','Under Review','Passed','Not Compliant')) or (r='mpdc' and s not in ('Pending','Under Review','Compliant','Not Compliant')) or s is null then raise exception 'Invalid evaluation result'; end if;
 if exists(select 1 from public.revision_requests where application_id=app_id and resolved_at is null and revision_requests.office=r::text) then raise exception 'Wait for the client to resubmit revisions'; end if;
 insert into public.evaluations(application_id,office,status,comments,evaluator_id) values(app_id,office,s,coalesce(payload->>'comments',''),auth.uid());
 if s in ('Passed','Compliant') then
 if r='engineering' and a.mpdc_required and not a.mpdc_routed then update public.applications set mpdc_routed=true where id=app_id; perform public.set_status(app_id,'Pending MPDC Evaluation','MPDC','Technical evaluation passed; routed to MPDC'); perform public.notify(app_id,'MPDC review assigned','Application requires zoning review','mpdc'); end if;
 if public.evaluations_complete(app_id) then perform public.set_status(app_id,'For Assessment','Admin','All required evaluations completed'); end if;
 else perform public.set_status(app_id,case when r='engineering' then 'Under Engineering Evaluation' else 'Under MPDC Evaluation' end,case when r='engineering' then 'Engineering Office' else 'MPDC' end,coalesce(payload->>'comments','')); end if;
 if exists(select 1 from public.revision_requests where application_id=app_id and resolved_at is null) then perform public.set_status(app_id,'For Revision','Reviewing offices','Outstanding revision requests require corrections'); end if;
 perform public.notify(app_id,'Evaluation updated',office||': '||s,'admin'); end if;
 elsif action='resubmit' then
 if a.applicant_id<>auth.uid() or a.status<>'For Revision' then raise exception 'No revision available'; end if;
 for revision in select * from public.revision_requests where application_id=app_id and resolved_at is null loop
 if not exists(select 1 from public.document_versions where revision_id=revision.id and created_at>=revision.created_at) then raise exception 'Upload corrected PDFs linked to every open revision first'; end if;
 update public.revision_requests set resolved_at=now(),updated_at=now() where id=revision.id;
 perform public.notify(app_id,'Revised documents submitted','Review the corrected documents',revision.office); end loop;
 perform public.set_status(app_id,'Resubmitted','Reviewing offices','Corrected documents submitted');
 elsif action='route_mpdc' then
 if r<>'admin' or a.status in ('Draft','Approved') then raise exception 'Routing denied'; end if;
 update public.applications set mpdc_routed=true,mpdc_required=true where id=app_id;
 perform public.set_status(app_id,'Pending MPDC Evaluation','MPDC','Routed by Admin'); perform public.notify(app_id,'MPDC review assigned','Application requires review','mpdc');
 elsif action='verify_document' then
 if r<>'admin' then raise exception 'Admin required'; end if;
 update public.application_documents set verified=(payload->>'verified')::boolean,remarks=payload->>'remarks',updated_at=now() where id=(payload->>'document_id')::uuid and application_id=app_id;
 elsif action='assess' then
 if r<>'admin' or not public.evaluations_complete(app_id) or a.status not in ('For Assessment','For Payment','For Final Approval') then raise exception 'Completed evaluations required before assessment'; end if;
 if exists(select 1 from public.payments where application_id=app_id) then raise exception 'An assessment already exists'; end if;
 insert into public.payments(application_id,amount,instructions) values(app_id,(payload->>'amount')::numeric,coalesce(payload->>'instructions',''));
 perform public.set_status(app_id,'For Payment','Admin','Payment assessment available');
 elsif action='record_payment' then
 if r<>'admin' or a.status not in ('For Payment','For Final Approval') then raise exception 'Payment recording denied'; end if;
 s:=payload->>'status'; if s not in ('Paid','Payment Verified','For Payment') then raise exception 'Invalid payment status'; end if;
 if s in ('Paid','Payment Verified') and length(trim(coalesce(payload->>'reference','')))=0 then raise exception 'Payment reference required'; end if;
 update public.payments set status=s,reference=payload->>'reference',updated_at=now() where application_id=app_id;
 if not found then raise exception 'Assessment missing'; end if;
 perform public.set_status(app_id,case when s='Payment Verified' then 'For Final Approval' else 'For Payment' end,'Admin','Payment status: '||s);
 elsif action in ('approve','reject') then
 if r<>'admin' or not exists(select 1 from public.profiles where id=auth.uid() and can_approve) then raise exception 'Authorized Building Official required'; end if;
 if action='approve' then
 if a.status<>'For Final Approval' or not public.evaluations_complete(app_id) or not exists(select 1 from public.payments where application_id=app_id and status='Payment Verified') then raise exception 'Required evaluations and verified payment must be completed'; end if;
 perform public.set_status(app_id,'Approved','Admin','Approved by authorized Building Official');
 else if a.status in ('Draft','Approved') or length(trim(coalesce(payload->>'remarks','')))<5 then raise exception 'Provide rejection remarks for an active application'; end if; perform public.set_status(app_id,'Rejected','Admin',payload->>'remarks'); end if;
 elsif action='release' then
 if r<>'admin' or a.status<>'Approved' then raise exception 'Approval required before release'; end if;
 pid:=(payload->>'permit_id')::uuid;
 update public.permits set released_at=now() where id=pid and application_id=app_id;
 if not found then raise exception 'Upload an official permit PDF first'; end if;
 perform public.set_status(app_id,'Released','Admin','Official permit is available for download');
 else raise exception 'Unknown workflow action'; end if;
 perform public.audit(app_id,action,payload);
end $$;
create function public.register_document(app_id uuid,kind text,bucket text,storage_path text,file_name text,file_size bigint,revision_id uuid default null) returns uuid language plpgsql security definer set search_path='' as $$
declare a public.applications; doc uuid; vid uuid; n integer; expected_bucket text; begin
 select * into a from public.applications where id=app_id for update;
 if not public.can_access(app_id) then raise exception 'Access denied'; end if;
 if kind='permit' then
 if public.my_role()<>'admin' or a.status<>'Approved' or bucket<>'released-permits' then raise exception 'Approved application required'; end if;
 insert into public.permits(application_id,reference_number,storage_path,approved_at) values(app_id,a.reference_number,storage_path,(select max(created_at) from public.application_status_history where application_id=app_id and status='Approved')) returning id into vid;
 else
 if a.applicant_id<>auth.uid() then raise exception 'Only applicant may upload supporting documents'; end if;
 if kind='payment_proof' then
 if a.status<>'For Payment' then raise exception 'Payment assessment required'; end if; expected_bucket:='application-documents';
 else
 if a.status not in ('Draft','For Revision') then raise exception 'Documents are locked'; end if;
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
create function public.update_profile(full_name text,contact_number text) returns void language plpgsql security definer set search_path='' as $$ begin if length(trim(full_name))<2 then raise exception 'Full name required'; end if; update public.profiles set full_name=update_profile.full_name,contact_number=update_profile.contact_number,updated_at=now() where id=auth.uid(); end $$;
create function public.update_staff(target_id uuid,new_role public.app_role,approval_permission boolean default false) returns void language plpgsql security definer set search_path='' as $$ begin if not exists(select 1 from public.profiles where id=auth.uid() and role='admin' and can_manage_users) then raise exception 'User management permission required'; end if; if target_id=auth.uid() then raise exception 'Use another authorized manager to change your own permissions'; end if; update public.profiles set role=new_role,can_approve=(new_role='admin' and approval_permission),can_manage_users=false,updated_at=now() where id=target_id; perform public.audit(null,'Staff permissions updated',jsonb_build_object('target',target_id,'role',new_role,'approval',approval_permission)); end $$;
create function public.update_settings(new_mode text) returns void language plpgsql security definer set search_path='' as $$ begin if public.my_role()<>'admin' then raise exception 'Admin required'; end if; update public.settings set workflow_mode=new_mode,updated_at=now(); perform public.audit(null,'Workflow configuration updated',jsonb_build_object('mode',new_mode)); end $$;
create function public.log_session(event text) returns void language plpgsql security definer set search_path='' as $$ begin if auth.uid() is null or event not in ('Login','Logout') then raise exception 'Invalid session event'; end if; perform public.audit(null,event); end $$;
