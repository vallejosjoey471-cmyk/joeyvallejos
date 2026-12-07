-- Keep the public paper-flow wrapper and its approval/release guards intact.
-- Only assigned Engineering can verify supporting documents; Admin reads results.
create or replace function public.workflow_action_before_paper_flow(app_id uuid,action text,payload jsonb default '{}') returns void language plpgsql security definer set search_path='' as $$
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
 if r is distinct from 'engineering' or not coalesce(a.engineering_routed,false) then raise exception 'Assigned Engineering reviewer required'; end if;
 if a.status in ('Draft','Approved','For Mayor Review','Ready for Release','Paper Released') then raise exception 'Supporting document verification is closed for this application'; end if;
 if jsonb_typeof(payload->'verified') is distinct from 'boolean' then raise exception 'Verification must be true or false'; end if;
 update public.application_documents set verified=(payload->>'verified')::boolean,remarks=payload->>'remarks',updated_at=now()
 where id=(payload->>'document_id')::uuid and application_id=app_id and kind not in ('permit','payment_proof','Building Permit Application Form');
 if not found then raise exception 'Supporting document unavailable for verification'; end if;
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
revoke all on function public.workflow_action_before_paper_flow(uuid,text,jsonb) from public,anon,authenticated;
