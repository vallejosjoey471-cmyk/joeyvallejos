-- Engineering and MPDC personnel may read only their own portal session events.
-- The existing administrator audit policy remains unchanged.
create policy staff_own_session_logs_read
on public.audit_logs
for select
to authenticated
using (
  user_id = (select auth.uid())
  and public.my_role() in ('engineering', 'mpdc')
  and activity in ('Login', 'Logout')
);