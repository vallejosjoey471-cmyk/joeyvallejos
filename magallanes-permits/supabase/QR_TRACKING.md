# QR application tracking

Apply `supabase/migrations/008_qr_tracking.sql` after migrations 001�007 in Supabase SQL Editor. Refresh the portal afterward.

- Draft creation remains separate from submission. A Client uploads supporting PDFs and submits their own draft. Submission records status Submitted, Engineering Office routing, a timestamp, and one tracking token in a transaction.
- Already submitted applications receive tokens during this migration. Their previous statuses/history are retained; no historical SMS is backfilled.
- The submitted application's Overview displays its QR code, Download QR, and Open tracking page.
- Engineering receives Submitted applications under New Applications. Evaluation supports Under Review and For Compliance. For Compliance creates the existing revision request and requires corrected PDFs before resubmission. Internal status remains For Revision; the public tracking page labels it For Compliance.
- Engineering passing continues to route to MPDC. Existing Mayor's Office and physical-release handovers are retained.
- Scan the same QR after each update. `/track/[token]` loads the current database record and refreshes every 5 seconds while visible. It does not require login. Refresh status checks immediately.
- Public tracking reveals the application reference, status, office, timestamps and staff names on history entries. It excludes applicant name/contact, uploaded files, historical comments, and raw staff IDs. Anyone holding the link can view this limited tracking information, so keep QR links private.
- SMS remains disabled (`SMS_ENABLED=false`). In-app notifications continue. SMS can be activated separately with provider credits and the worker.

## Phone access

A QR pointing to localhost works only on the computer itself. For a phone, open the portal using its accessible HTTPS deployment address before downloading the QR. For local testing, both devices must be able to reach the computer over the same network and the development server must be allowed through the firewall. You can set `NEXT_PUBLIC_TRACKING_BASE_URL` in `.env.local` to an accessible base URL, then restart the development server or rebuild for deployment. Keep that hostname stable so printed QR codes continue working. The token does not change when the site's address changes, but a previously downloaded QR still contains its original hostname.

## Validation

`npm.cmd run typecheck`, `npm.cmd run build`, `npm.cmd run test:db`. Database checks cover draft/submission restrictions, token persistence, anonymous minimal tracking, missing links, and denied direct access to applications/documents. Live Supabase setup and physical phone scanning must be checked after applying migration 008.

## Latest office remarks
Apply migration 009_tracking_office_remarks.sql after 008. The tracking page displays the latest office and the client-facing remarks for the current status, alongside a plain-language summary. Submitted applications display 'Your application has been submitted successfully.' and 'Application received. Awaiting review.' Changes made by authorized staff appear on the same tracking link within the next 5-second refresh while visible, or immediately after clicking Refresh status. Staff should enter client-facing review remarks; the current remark is visible to anyone with the tracking token. Personal applicant data and files remain excluded.
