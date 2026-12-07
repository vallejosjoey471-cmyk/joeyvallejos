-- Transactional SMS queue. No historical messages are backfilled.
create table public.sms_outbox (
 id uuid primary key default gen_random_uuid(),
 application_id uuid not null references public.applications on delete cascade,
 history_id uuid not null references public.application_status_history on delete cascade,
 office text not null, recipient text not null, message text not null,
 status text not null default 'pending' check(status in ('pending','processing','accepted','failed','unknown','invalid_number')),
 provider_id text, attempts integer not null default 0, error_code text,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(history_id,office)
);
alter table public.sms_outbox enable row level security;
revoke all on public.sms_outbox from public,anon,authenticated;
grant select,update on public.sms_outbox to service_role;
create policy sms_worker on public.sms_outbox for all to service_role using(true) with check(true);
create index sms_outbox_pending on public.sms_outbox(created_at) where status='pending';

create function public.queue_office_sms() returns trigger language plpgsql security definer set search_path='' as $$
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
 if new.status='Pending Engineering Review' and a.mpdc_routed then destinations:=array_append(destinations,'MPDC'); end if;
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
revoke all on function public.queue_office_sms() from public,anon,authenticated;
create trigger queue_office_sms after insert on public.application_status_history for each row execute function public.queue_office_sms();

create function public.claim_office_sms() returns setof public.sms_outbox
language plpgsql security definer set search_path='' as $$
begin
 -- Never automatically resend an uncertain attempt: it may already have reached the provider.
 update public.sms_outbox set status='unknown',error_code='worker_interrupted',updated_at=now() where status='processing' and updated_at<now()-interval '2 minutes';
 return query with next_message as (
  select id from public.sms_outbox where status='pending' order by created_at,id for update skip locked limit 1
 ) update public.sms_outbox s set status='processing',attempts=s.attempts+1,updated_at=now()
 from next_message n where s.id=n.id returning s.*;
end $$;
revoke all on function public.claim_office_sms() from public,anon,authenticated;
grant execute on function public.claim_office_sms() to service_role;
