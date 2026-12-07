-- New supporting-document/payment-proof uploads accept pictures only.
-- Existing PDFs are retained and remain readable; official permit PDFs are unchanged.
update storage.buckets set allowed_mime_types=array['image/jpeg','image/png','image/webp'] where id in ('application-documents','revised-documents');
