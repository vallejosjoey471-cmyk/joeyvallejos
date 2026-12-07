-- One permanent unguessable tracking token per submitted application.
alter table public.applications add column tracking_token uuid unique;
update public.applications set tracking_token=gen_random_uuid() where submitted_at is not null;
create function public.keep_tracking_token() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' and old.tracking_token is not null then new.tracking_token:=old.tracking_token; end if;
 if new.submitted_at is not null and new.tracking_token is null then new.tracking_token:=gen_random_uuid(); end if;
 return new;
end $$;
revoke all on function public.keep_tracking_token() from public,anon,authenticated;
create trigger keep_tracking_token before insert or update on public.applications for each row execute function public.keep_tracking_token();

create or replace function public.submit_application(app_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare a public.applications; begin
 select * into a from public.applications where id=app_id for update;
 if a.applicant_id is distinct from auth.uid() or a.status<>'Draft' then raise exception 'Only your own draft may be submitted'; end if;
 if not exists(select 1 from public.document_versions where application_id=app_id and kind not in ('payment_proof','permit')) then raise exception 'Upload supporting PDFs before submission'; end if;
 update public.applications set submitted_at=now(),engineering_routed=true,mpdc_routed=(select workflow_mode='parallel' from public.settings) where id=app_id;
 perform public.set_status(app_id,'Submitted','Engineering Office','Submitted online. Engineering review queued automatically.');
 perform public.notify(app_id,'New application','A new application requires technical review','engineering');
 if (select mpdc_routed from public.applications where id=app_id) then perform public.notify(app_id,'MPDC review assigned','Application ready for zoning review','mpdc'); end if;
 perform public.audit(app_id,'Application submitted');
end $$;

-- Read-only public lookup by secret token. No applicant data, remarks or files.
create function public.track_application(token uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'reference_number',a.reference_number,'status',a.status,'current_office',a.current_office,
  'submitted_at',a.submitted_at,'updated_at',a.updated_at,
  'history',coalesce((select jsonb_agg(jsonb_build_object('id',h.id,'status',h.status,'office',h.office,'created_at',h.created_at,'updated_by',case when p.role in ('engineering','mpdc','admin') then p.full_name else 'Client' end) order by h.created_at desc,h.id desc)
  from public.application_status_history h left join public.profiles p on p.id=h.actor_id
  where h.application_id=a.id and h.status<>'Draft'),'[]'::jsonb))
 from public.applications a where a.tracking_token=token and a.submitted_at is not null;
$$;
revoke all on function public.track_application(uuid) from public,anon,authenticated;
grant execute on function public.track_application(uuid) to anon,authenticated;

-- Include parallel MPDC routing for the new Submitted initial state.
create or replace function public.queue_office_sms() returns trigger language plpgsql security definer set search_path='' as $$
declare a public.applications; previous_office text; destination text; phone text; destinations text[]; body text; begin
 if new.status='Draft' then return new; end if;
 select * into a from public.applications where id=new.application_id;
 select h.office into previous_office from public.application_status_history h where h.application_id=new.application_id and h.id<>new.id order by h.created_at desc,h.id desc limit 1;
 if previous_office is not distinct from new.office and new.status not in ('Ready for Release','Paper Released','Released') then return new; end if;
 -- Use the contact entered in this application, never a supplied API destination.
 phone:=regexp_replace(coalesce(a.applicant->>'contact_number',''),'[^0-9]','','g');
 if phone ~ '^09[0-9]{9}$' then phone:='63'||substr(phone,2);
 elsif phone ~ '^9[0-9]{9}$' then phone:='63'||phone; end if;
 destinations:=array[coalesce(new.office,'Municipal Office')];
 if new.status in ('Submitted','Pending Engineering Review') and a.mpdc_routed then destinations:=array_append(destinations,'MPDC'); end if;
 foreach destination in array destinations loop
  body:='Magallanes Permit '||a.reference_number||': Ang imong papeles naa na sa '||destination||'.';
  if new.status='Ready for Release' then body:=body||' Ready for release na ang imong papeles.';
  elsif new.status in ('Paper Released','Released') then body:='Magallanes Permit '||a.reference_number||': Na-release na ang imong papeles sa '||destination||'.'; end if;
  insert into public.sms_outbox(application_id,history_id,office,recipient,message,status)
  values(a.id,new.id,destination,case when phone ~ '^639[0-9]{9}$' then '+'||phone else phone end,body,case when phone ~ '^639[0-9]{9}$' then 'pending' else 'invalid_number' end)
  on conflict(history_id,office) do nothing;
 end loop;
 return new;
end $$;
