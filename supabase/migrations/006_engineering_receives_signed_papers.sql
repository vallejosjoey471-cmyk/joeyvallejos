create or replace function public.paper_handover(app_id uuid,action text,remarks text) returns void
language plpgsql security definer set search_path='' as $$
declare a public.applications; begin
 select * into a from public.applications where id=app_id for update;
 if not public.can_access(app_id) then raise exception 'Application unavailable'; end if;
 if length(trim(coalesce(remarks,'')))<5 then raise exception 'Provide handover remarks'; end if;
 if action='return_from_mayor' then
  if public.my_role() is distinct from 'engineering' or not a.engineering_routed or a.status<>'For Mayor Review' then raise exception 'Assigned Engineering reviewer must record the return from Mayor''s Office'; end if;
  if not public.evaluations_complete(app_id) then raise exception 'Complete office reviews and resolve revisions first'; end if;
  update public.applications set engineering_routed=true where id=app_id;
  perform public.set_status(app_id,'Ready for Release','Engineering Office','Mayor''s Office review and signing completed; signed papers returned to Engineering. '||remarks);
  perform public.notify(app_id,'Signed papers returned','Signed papers are ready for release by Engineering. '||remarks,'engineering');
 elsif action='release_paper' then
  if public.my_role() is distinct from 'engineering' or not a.engineering_routed or a.status<>'Ready for Release' then raise exception 'Engineering may release only returned signed papers'; end if;
  if not public.evaluations_complete(app_id) then raise exception 'Outstanding reviews or revisions prevent paper release'; end if;
  perform public.set_status(app_id,'Paper Released','Engineering Office','Physical papers released to the recipient. '||remarks);
 else raise exception 'Unknown paper handover action'; end if;
 perform public.audit(app_id,action,jsonb_build_object('remarks',remarks));
end $$;
revoke all on function public.paper_handover(uuid,text,text) from public,anon;
grant execute on function public.paper_handover(uuid,text,text) to authenticated;

