-- Records physical routing only; this does not approve, sign, or release a permit.
alter table public.applications drop constraint applications_status_check;
alter table public.applications add constraint applications_status_check check(status in ('Draft','Submitted','Pending Engineering Review','Under Engineering Evaluation','Pending MPDC Evaluation','Under MPDC Evaluation','For Revision','Resubmitted','For Assessment','For Payment','For Final Approval','Approved','Rejected','Released','For Mayor Review'));

create function public.pass_to_mayor(app_id uuid,remarks text) returns void
language plpgsql security definer set search_path='' as $$
declare a public.applications; begin
 select * into a from public.applications where id=app_id for update;
 if public.my_role() is distinct from 'mpdc' or not public.can_access(app_id) or not coalesce(a.mpdc_routed,false) then raise exception 'Assigned MPDC reviewer required'; end if;
 if a.status not in ('Pending MPDC Evaluation','Under MPDC Evaluation','Resubmitted','For Revision','For Assessment') then raise exception 'Application is not awaiting MPDC review'; end if;
 if length(trim(coalesce(remarks,'')))<5 then raise exception 'Provide MPDC review remarks'; end if;
 if exists(select 1 from public.revision_requests r where r.application_id=app_id and r.resolved_at is null) then raise exception 'Resolve outstanding revisions before forwarding'; end if;
 if coalesce((select e.status from public.evaluations e where e.application_id=app_id and e.office='engineering' order by e.created_at desc,e.id desc limit 1),'Pending')<>'Passed' then raise exception 'Passed engineering review required'; end if;
 insert into public.evaluations(application_id,office,status,comments,evaluator_id) values(app_id,'mpdc','Compliant',remarks,auth.uid());
 perform public.set_status(app_id,'For Mayor Review','Mayor''s Office',remarks);
 perform public.notify(app_id,'Forwarded to Mayor''s Office','MPDC review completed. The application has been forwarded for review and signing.','admin');
 perform public.audit(app_id,'Forwarded to Mayor''s Office',jsonb_build_object('remarks',remarks));
end $$;
revoke all on function public.pass_to_mayor(uuid,text) from public,anon;
grant execute on function public.pass_to_mayor(uuid,text) to authenticated;
