-- Only the server's public client registration flow sets this app metadata.
-- Staff provisioning also creates a temporary Client profile, so role alone is insufficient.
begin;
create or replace function public.new_profile() returns trigger
language plpgsql security definer set search_path='' as $$
declare client_name text;
begin
 client_name:=coalesce(new.raw_user_meta_data->>'full_name','Applicant');
 insert into public.profiles(id,full_name,contact_number)
 values(new.id,client_name,coalesce(new.raw_user_meta_data->>'contact_number',''));
 if new.raw_app_meta_data->>'registration_source'='client_registration' then
  insert into public.notifications(user_id,title,message)
  select id,'New client registered',client_name||' registered a new client account.'
  from public.profiles where role='admin';
 end if;
 return new;
end $$;
revoke all on function public.new_profile() from public,anon,authenticated;
commit;
