begin;
create table if not exists public.registration_otps(
 id uuid primary key, phone text not null, ip_hash text not null, binding text not null,
 code_hash text not null, created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '5 minutes',
 attempts integer not null default 0 check(attempts between 0 and 5),
 state text not null default 'pending' check(state in ('pending','sent','used','invalid'))
);
create index if not exists registration_otps_phone_created on public.registration_otps(phone,created_at);
create index if not exists registration_otps_ip_created on public.registration_otps(ip_hash,created_at);
alter table public.registration_otps enable row level security;
revoke all on public.registration_otps from public,anon,authenticated;
grant select,insert,update,delete on public.registration_otps to service_role;

create or replace function public.start_registration_otp(p_id uuid,p_phone text,p_ip_hash text,p_binding text,p_code_hash text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 -- Serialize reservations across server instances, including global send limits.
 perform pg_advisory_xact_lock(73590221);
 if exists(select 1 from public.registration_otps where phone=p_phone and created_at>now()-interval '60 seconds') then
  return jsonb_build_object('error','Please wait 60 seconds before requesting another code.','status',429);
 end if;
 if (select count(*) from public.registration_otps where phone=p_phone and created_at>now()-interval '1 hour')>=5
 or (select count(*) from public.registration_otps where ip_hash=p_ip_hash and created_at>now()-interval '1 hour')>=10
 or (select count(*) from public.registration_otps where created_at>now()-interval '1 hour')>=60 then
  return jsonb_build_object('error','Too many verification requests. Please try again later.','status',429);
 end if;
 update public.registration_otps set state='invalid' where phone=p_phone and state in ('pending','sent');
 insert into public.registration_otps(id,phone,ip_hash,binding,code_hash) values(p_id,p_phone,p_ip_hash,p_binding,p_code_hash);
 delete from public.registration_otps where created_at<now()-interval '24 hours';
 return jsonb_build_object('id',p_id);
end $$;

create or replace function public.consume_registration_otp(p_id uuid,p_phone text,p_binding text,p_code_hash text)
returns boolean language plpgsql security definer set search_path='' as $$
declare challenge public.registration_otps;
begin
 select * into challenge from public.registration_otps where id=p_id for update;
 if not found or challenge.state<>'sent' or challenge.phone<>p_phone or challenge.binding<>p_binding
 or challenge.expires_at<=now() or challenge.attempts>=5 then return false;end if;
 update public.registration_otps set attempts=attempts+1 where id=p_id;
 if challenge.code_hash<>p_code_hash then return false;end if;
 update public.registration_otps set state='used' where id=p_id;
 return true;
end $$;
revoke all on function public.start_registration_otp(uuid,text,text,text,text),public.consume_registration_otp(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.start_registration_otp(uuid,text,text,text,text),public.consume_registration_otp(uuid,text,text,text) to service_role;

-- Public Auth sign-up cannot create a usable profile by bypassing the portal.
-- Protected app metadata can only be assigned by the backend's Admin API.
create or replace function public.new_profile() returns trigger
language plpgsql security definer set search_path='' as $$
declare client_name text;
begin
 if not coalesce((
  (new.raw_app_meta_data->>'registration_source'='client_registration'
   and new.raw_app_meta_data->>'contact_verified'='true')
  or nullif(new.raw_app_meta_data->>'provisioned_by','') is not null
 ),false) then return new;end if;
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
notify pgrst,'reload schema';
commit;
