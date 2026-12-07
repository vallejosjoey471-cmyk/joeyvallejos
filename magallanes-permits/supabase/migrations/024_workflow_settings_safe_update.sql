-- Keep safe-update protection enabled and target the singleton settings row.
create or replace function public.update_settings(new_mode text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if public.my_role() is distinct from 'admin' then raise exception 'Admin required'; end if;
 if new_mode is null or new_mode not in ('sequential','parallel') then raise exception 'Invalid workflow mode'; end if;
 update public.settings set workflow_mode=new_mode,updated_at=now() where id=true;
 if not found then raise exception 'Workflow settings unavailable'; end if;
 perform public.audit(null,'Workflow configuration updated',jsonb_build_object('mode',new_mode));
end $$;
revoke all on function public.update_settings(text) from public,anon;
grant execute on function public.update_settings(text) to authenticated;
