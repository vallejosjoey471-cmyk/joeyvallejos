-- Store a visual screening result on each uploaded image version.
-- Results are advisory only and do not replace Engineering/MPDC review.
alter table public.document_versions
 add column if not exists seal_scan_status text not null default 'not_scanned'
  check(seal_scan_status in ('found','not_found','unclear','not_configured','error','not_scanned')),
 add column if not exists seal_scan_summary text not null default 'Awaiting document scan.',
 add column if not exists seal_scan_signature text not null default 'unclear'
  check(seal_scan_signature in ('visible','not_visible','unclear')),
 add column if not exists seal_scan_seal text not null default 'unclear'
  check(seal_scan_seal in ('visible','not_visible','unclear')),
 add column if not exists seal_scan_stamp text not null default 'unclear'
  check(seal_scan_stamp in ('visible','not_visible','unclear')),
 add column if not exists seal_scan_at timestamptz;

create or replace function public.record_document_seal_scan(
 version_id uuid,
 scan_status text,
 scan_summary text,
 signature_result text,
 seal_result text,
 stamp_result text
) returns void language plpgsql security definer set search_path='' as $$
begin
 if scan_status not in ('found','not_found','unclear','not_configured','error')
  or signature_result not in ('visible','not_visible','unclear')
  or seal_result not in ('visible','not_visible','unclear')
  or stamp_result not in ('visible','not_visible','unclear') then
  raise exception 'Invalid document scan result';
 end if;
 update public.document_versions
 set seal_scan_status=scan_status,
     seal_scan_summary=left(coalesce(scan_summary,''),160),
     seal_scan_signature=signature_result,
     seal_scan_seal=seal_result,
     seal_scan_stamp=stamp_result,
     seal_scan_at=now()
 where id=version_id and uploaded_by=auth.uid()
  and kind not in ('permit','payment_proof');
 if not found then raise exception 'Uploaded supporting document unavailable'; end if;
end $$;
revoke execute on function public.record_document_seal_scan(uuid,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.record_document_seal_scan(uuid,text,text,text,text,text) to authenticated;
