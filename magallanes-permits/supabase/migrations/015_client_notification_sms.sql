-- Queue one SMS per NEW client application notification. Never replay old notifications.
begin;
alter table public.sms_outbox alter column history_id drop not null;
alter table public.sms_outbox add column if not exists notification_id uuid references public.notifications(id) on delete set null;
create unique index if not exists sms_outbox_notification_unique on public.sms_outbox(notification_id) where notification_id is not null;
create or replace function public.queue_client_notification_sms() returns trigger language plpgsql security definer set search_path='' as $$
declare a public.applications; phone text; body text;
begin
 if new.application_id is null then return new; end if;
 select * into a from public.applications where id=new.application_id;
 if not found or new.user_id<>a.applicant_id or a.status='Draft' then return new; end if;
 if not exists(select 1 from public.profiles where id=new.user_id and role='client') then return new; end if;
 phone:=regexp_replace(coalesce(nullif(a.applicant->>'contact_number',''),(select contact_number from public.profiles where id=new.user_id),''),'[^0-9]','','g');
 if phone ~ '^09[0-9]{9}$' then phone:='63'||substr(phone,2); elsif phone ~ '^9[0-9]{9}$' then phone:='63'||phone; end if;
 body:='BuildTrack '||a.reference_number||': '||coalesce(new.title,'Application update')||'. '||coalesce(new.message,'');
 -- The default UniSMS sender does not allow links. The portal retains full details.
 body:=regexp_replace(body,'(https?://|www\.)[^[:space:]]+','','gi');
 body:=left(regexp_replace(body,'[[:space:]]+',' ','g'),160);
 insert into public.sms_outbox(application_id,history_id,notification_id,office,recipient,message,status)
 values(a.id,null,new.id,coalesce(a.current_office,'Municipal Office'),case when phone ~ '^639[0-9]{9}$' then '+'||phone else phone end,body,case when phone ~ '^639[0-9]{9}$' then 'pending' else 'invalid_number' end)
 on conflict(notification_id) where notification_id is not null do nothing;
 return new;
end $$;
revoke all on function public.queue_client_notification_sms() from public,anon,authenticated;
drop trigger if exists queue_client_notification_sms on public.notifications;
create trigger queue_client_notification_sms after insert on public.notifications for each row execute function public.queue_client_notification_sms();
-- Status changes already create a client notification, so avoid a second office-transfer SMS.
drop trigger if exists queue_office_sms on public.application_status_history;
commit;
