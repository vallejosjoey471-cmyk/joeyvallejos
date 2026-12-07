-- Application updates stay in portal notifications / tracking. Auth OTP is separate.
begin;
drop trigger if exists queue_client_notification_sms on public.notifications;
drop trigger if exists queue_office_sms on public.application_status_history;
-- Keep history, and stop old workers from claiming jobs even if restarted.
update public.sms_outbox set status='failed',error_code='application_sms_disabled',updated_at=now() where status='pending';
-- Already submitted requests cannot be recalled; keep their uncertain state explicit.
update public.sms_outbox set status='unknown',error_code='application_sms_disabled_in_flight',updated_at=now() where status='processing';
create or replace function public.claim_office_sms() returns setof public.sms_outbox
language sql security definer set search_path='' as $$
 select * from public.sms_outbox where false
$$;
revoke all on function public.claim_office_sms() from public,anon,authenticated;
grant execute on function public.claim_office_sms() to service_role;
commit;
