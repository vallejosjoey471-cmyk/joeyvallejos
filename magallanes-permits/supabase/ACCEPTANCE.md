# Live Supabase acceptance checklist

Use a staging Supabase project and separate verified accounts: two Clients, Engineering, MPDC, ordinary Admin, authorized official Admin, system manager. Do not use real private applicant records in testing.

- Confirm email verification and password reset complete through allowed callback URLs; expired links fail clearly. Login/logout and refreshed sessions work.
- Client A saves a draft and uploads a PDF. Reject non-PDF content and files over 20 MB. Preview the PDF. Client B cannot query A's application, versions, notifications, private Storage paths or permit endpoints, including direct REST requests.
- Submit A's draft; one unique reference, submission time, Engineering queue entry, Admin visibility, status history and notifications appear without manual forwarding. Engineering cannot view the other client's draft. MPDC cannot view sequential applications until routed.
- Engineering marks Under Review, requests a correction; Client receives instructions. A new version linked to that revision is required for resubmission. Old versions remain readable to authorized reviewers. Engineering gets a notification.
- Engineering passes; MPDC automatically gains access and a notification. MPDC requests and reviews a correction, then marks Compliant. History shows the responsible office at each step. Final status becomes For Assessment.
- In parallel mode both offices receive a newly submitted application. One office passing must not hide the other office's open revision or allow approval. Resubmitted revisions return to their requesting offices.
- Admin records the actual assessed fees/instructions. Client sees the amount, uploads payment proof; Admin previews it and records/ verifies a reference. Ordinary Admin, Engineering, MPDC and Client cannot approve by RPC or direct table update. An authorized official cannot approve before all evaluations and payment verification.
- Official approves; Admin uploads the actual official permit PDF. Client cannot read the unreleased permit by table, Storage or signed URL endpoint. After release, only that applicant and authorized Admin can download it. Existing uploaded signatures/seals are preserved.
- Staff cannot escalate their own role or edit immutable audit rows; ordinary Admin cannot change staff roles. User management and final approval permissions are distinct. RLS denies unauthorized direct inserts/updates, not only UI actions.
- Check unread counts and Realtime updates in another signed-in browser. Check dashboard totals/search/status filters/CSV against actual records and evaluate mobile/tablet layouts and keyboard dialog navigation.
- Restore staging database and Storage backups together, and verify restored PDFs and references.

Record tester, date, project, account role, expected/actual result and evidence for each check. Do not mark this checklist passed from an empty-database build or embedded SQL test.
