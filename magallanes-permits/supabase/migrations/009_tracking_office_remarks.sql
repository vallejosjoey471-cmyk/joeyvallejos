-- Expose the current client-facing office remarks through the existing tracking token.
create or replace function public.track_application(token uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'reference_number',a.reference_number,'status',a.status,'current_office',a.current_office,
  'submitted_at',a.submitted_at,'updated_at',a.updated_at,
  'office_remarks',case when a.status='Submitted' then 'Application received. Awaiting review.' else coalesce((select nullif(trim(h.remarks),'') from public.application_status_history h where h.application_id=a.id and h.status=a.status order by h.created_at desc,h.id desc limit 1),'No office remarks yet.') end,
  'history',coalesce((select jsonb_agg(jsonb_build_object('id',h.id,'status',h.status,'office',h.office,'created_at',h.created_at,'updated_by',case when p.role in ('engineering','mpdc','admin') then p.full_name else 'Client' end) order by h.created_at desc,h.id desc)
  from public.application_status_history h left join public.profiles p on p.id=h.actor_id
  where h.application_id=a.id and h.status<>'Draft'),'[]'::jsonb))
 from public.applications a where a.tracking_token=token and a.submitted_at is not null;
$$;
revoke all on function public.track_application(uuid) from public,anon,authenticated;
grant execute on function public.track_application(uuid) to anon,authenticated;

