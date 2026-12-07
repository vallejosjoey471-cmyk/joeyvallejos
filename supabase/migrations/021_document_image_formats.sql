-- Keep original and revised picture uploads consistent with the upload form.
update storage.buckets set allowed_mime_types=array(select distinct mime from unnest(coalesce(allowed_mime_types,array[]::text[])||array['application/pdf','image/jpeg','image/png','image/webp']) as mime) where id in ('application-documents','revised-documents') and allowed_mime_types is not null;
