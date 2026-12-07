# Magallanes Online Building Permit Management System

One Next.js application with exactly four role workspaces: Admin, Engineering Office, MPDC and Client. All application persistence uses Supabase. There is no demo database or local-storage fallback. Authentication uses Supabase cookie sessions; sensitive mutations run in PostgreSQL functions with authorization checks. Private PDFs use short-lived signed URLs.

## Local setup

1. Install Node.js 22+ and run `npm install` in this directory (PowerShell: `npm.cmd install`).
2. Create a Supabase project. Run SQL files in `supabase/migrations` **in numeric order**, using the Supabase SQL editor. These target a fresh project; do not apply blindly to an existing database.
3. Copy `.env.example` to `.env.local`. Set the actual Supabase project URL and anon/publishable key. A service-role key is neither required nor used.
4. In Supabase Authentication, enable email confirmation, configure SMTP for production, set Site URL, and allow redirects to `http://localhost:3000/auth/callback` and `http://localhost:3000/auth/reset`. Add corresponding production URLs when deployed. Configure a minimum 12-character password policy and available leaked-password protections in Supabase, in addition to the UI checks. Configure auth rate limits/CAPTCHA as appropriate for the municipality.
5. Run `npm run dev`, then visit http://localhost:3000. Register and verify an account. Public registration always creates a Client, regardless of user metadata.
6. Bootstrap the first authorized administrator in the SQL editor, using a verified account's UUID:

```sql
update public.profiles
set role = 'admin', can_manage_users = true, can_approve = false
where id = 'REPLACE_WITH_VERIFIED_ACCOUNT_UUID';
```

Give `can_approve = true` only to an appropriately authorized Building Official's Admin account. Other staff can be assigned Engineering, MPDC or Admin from User Management. Only the bootstrap manager can manage staff; creating additional managers requires a deliberate database-owner update. Approval and user management are separate privileges.

## Workflow

The registration form offers an optional Username instead of Email. Clients can choose a unique username in `letters.numbers` format; if blank, the system uses `client.<10-digit Philippine mobile number>`. Clients may sign in using that username or their contact number. Middle name is optional. Existing email accounts can still sign in by email. Staff aliases `admin.123`, `engineering.123` and `mpdc.123` are reserved. Username validation is shared between registration and login, with one message at a time for double spaces, three repeated letters, missing period and invalid numeric suffix. Custom-username signup and contact-number login were verified against a temporary live Supabase account, which was then removed.

Email-free registration runs through `/api/auth/register` and requires `SUPABASE_AUTH_ADMIN_KEY` in server-only `.env.local` or deployment secrets. It uses Supabase Auth Admin API to create a password account with a reserved internal `@clients.magallanes.invalid` authentication identifier. This identifier is not an applicant contact email and is hidden from applicant details. It is not anonymous authentication. No email/SMS verification is claimed for these accounts; `contact_verified` is false, and contact information remains self-declared. The database trigger assigns Client regardless of submitted metadata. This route enforces name/contact/password validation and a single-process signup throttle (5 requests per IP/hour and 30 total/hour); multi-instance hosting should replace this with shared persistent rate limiting and configured CAPTCHA. Email-provided accounts continue to use ordinary email confirmation. Email-free accounts need office-assisted recovery until a verified recovery channel is linked; the SMS recovery form only works with a separately verified Supabase Auth phone identity and configured provider. A live temporary test verified email-free signup, username/password login and Client role, then removed the test account.

### Pre-created staff accounts

To provision Admin, Engineering and MPDC without public registration, put a Supabase **secret** (or legacy service-role) key in the ignored `.env.staff.local` file as `SUPABASE_SECRET_KEY`. Never put that key in a `NEXT_PUBLIC_` variable or send it to the browser. Apply the migrations first, then run `npm run setup:staff`. The script uses Supabase Auth Admin API to create confirmed users, then assigns database roles. It retains existing passwords on rerun and saves newly generated passwords to ignored `.staff-accounts.json`. Accounts default to `admin@magallanes.test`, `engineering@magallanes.test` and `mpdc@magallanes.test`; `.test` addresses cannot receive email and are only for development. Override them with real staff emails in `.env.staff.local` for operational use. Default Admin has user management but no final approval permission. Keep the generated credentials private and replace development accounts/passwords before production use. This command requires a trusted project administrator's key; the publishable key alone cannot provision privileged users.

- Client saves a draft, uploads PDFs, then submits. Submission atomically assigns Engineering access and records status, notifications and audit entries.
- Sequential mode routes to MPDC after Engineering passes. Parallel mode grants both offices access on submission. Mode changes apply to future submissions. MPDC is required by the supplied configuration; confirm applicable local procedure before operation. No legal document checklist or fees are invented: document categories are suggested, while assessments/instructions are entered by staff.
- Reviewers record evaluations or request revisions. Each open revision needs a new linked PDF before resubmission. Old versions remain available. Conflicting parallel results cannot bypass the final evaluation gate.
- Admin records a fee assessment, payment reference and verification. This is payment recording, **not an online payment gateway**. Clients may attach payment proof.
- Only an Admin with `can_approve` can approve. The database checks all required latest evaluations, unresolved revisions and verified payment. Admin then uploads the actual official PDF and releases it separately. No signatures/seals are generated.
- Clients can preview their own supporting documents and download only released permits. Signed links expire after 60 seconds; recipients must keep them private until expiry.

The sidebar modules share the application's searchable detail workspace. Evaluation History is available in each application's Evaluations tab; document verification, timeline, revision history, payments and permit issuance have dedicated detail tabs. Reports export actual visible applications to CSV. User creation is through verified registration, followed by authorized role assignment; there is no privileged frontend account-creation API.

Admin has dedicated User Management, Audit Logs, Reports and Settings pages. User Management searches registered profiles and saves role/approval changes through `update_staff`, with confirmation and `can_manage_users` enforcement; self and manager accounts cannot be edited through this screen. Audit Logs shows the latest 250 entries with actor, application and expandable details. Reports filters actual accessible applications by search, status, permit type and submission dates, then exports exactly those records to spreadsheet-safe CSV. Settings loads and saves the existing sequential/parallel workflow through `update_settings`; changes apply only to future submissions. Loading, error/retry and empty states are provided. Admin page data refreshes after successful changes and from the refresh controls. These pages use the existing database functions and require no additional migration.

## Validation

Supporting-document verification belongs to the assigned Engineering Office. Admin can read the results but cannot verify/reset documents. Apply `012_engineering_document_verification.sql` to existing databases before using the Engineering Verify controls. This migration updates the permission-checked workflow implementation while retaining the paper-flow wrapper and existing payment/approval/release rules. Verification remains separate from the final technical evaluation; closed applications, payment proofs and official permits cannot be verified through this supporting-document action.

Application references use `BP` for Building Permits and `OP` for Occupancy Permits. Apply `013_permit_reference_prefix.sql` to existing databases to update existing references and assign the correct prefix to new applications.

### Demo clients and applications

`node --env-file=.env.local scripts/seed-demo-supporting-documents.mjs` adds visibly labeled DEMO/SAMPLE PNGs for the supporting document categories on the existing demo batch. It checks the project, batch and applicant before writing, preserves existing document versions, and records system-seeding audit entries. Physical envelopes and actual inspection are excluded. These images are software-testing examples, not evidence of an applicant submission, signatures, notarization, certification or approval. No verification, evaluation or application status is changed. The script permits PNG in the private application-documents bucket if necessary, preserving existing allowed formats. Rerun to resume an interrupted batch.

`node --env-file=.env.local scripts/seed-demo-clients.mjs` creates or resumes the same 90-account demo batch using the server-only admin credential. It adds 45 Building and 45 Occupancy applications, one private placeholder PDF each, status history, demo audit records and notifications. Applications and PDFs explicitly identify themselves as DEMO/testing data. Historical dates are simulated; no real approvals, professional signatures, seals, assessments or payments are fabricated. New applications are visible to Engineering and Admin; MPDC visibility follows the current sequential/parallel configuration. Generated usernames follow `letters.numbers`, and each account has a distinct strong password. Private credentials and resumable identifiers are saved to ignored `.demo-clients.csv` and `.demo-clients.json`. Keep these files private; rerunning resumes that batch instead of duplicating accounts.

Password recovery from the portal uses a contact number and Supabase SMS OTP. Enable the Phone Auth provider and configure an SMS provider in Supabase before using it. The number must already be linked and verified in **Supabase Auth**, not merely saved in `profiles.contact_number`. Existing email-only registrations and seeded staff accounts do not automatically have a verified Auth phone identity. The recovery form never creates a new account (`shouldCreateUser: false`) and updates the password only after OTP verification. SMS delivery has not been verified against the live project. See [Supabase phone authentication](https://supabase.com/docs/guides/auth/phone-login).

```text
npm run typecheck
npm run build
npm run test:db
```

`test:db` executes migrations and workflow/RLS checks against an ephemeral embedded PostgreSQL instance with minimal Supabase auth/storage schema stubs. It uses synthetic test-only identities and does not populate production. It cannot verify Supabase SMTP, Storage HTTP delivery, Realtime service behavior or browser sessions. See `supabase/ACCEPTANCE.md` for the required separate-account live acceptance checks. Without an actual configured Supabase project these checks remain pending; do not treat this code as a verified government production deployment.

## Deployment and operations

Deploy as a **Node.js Next.js application** (e.g. a compatible Node host). Set the two public environment variables before building, run `npm run build` then `npm start`. They are public project identifiers/keys, while RLS enforces access. Do not deploy this as a static export: uploads and authentication callbacks require server routes. A Sites project identifier is reserved in `.openai/hosting.json`; that reservation does not constitute a deployed site. This standard Next.js build is not packaged as a Sites Worker.

Supabase database migrations, SMTP settings and account authorization must be applied by someone with project access. No live Supabase project is provisioned by this repository. Keep the SQL files versioned and back up before future migrations. Configure Supabase backups/PITR according to the selected plan and retention requirements, and schedule restore drills. **Database backups do not replace Storage object backups**: independently export private buckets to protected storage, retain version metadata, and test recovery of both database and files. Monitor Auth logs, database errors, storage quotas and application audit logs. Supabase Auth logs are the authoritative login/security record; portal Login/Logout audit entries record successful app actions and cannot represent browser closure or all external Auth activity.

Current limitations: no integrated online payment gateway, automated legal compliance determination, permit generation, email notification delivery beyond Auth emails, malware scanning or official digital signing. Administrative audit listing shows the latest 250 events; exported application reports include accessible application metadata. Production deployment and all four live role/account tests require project credentials and infrastructure configuration.

Authorization patterns follow the [Supabase database function guidance](https://supabase.com/docs/guides/database/functions), [RLS documentation](https://supabase.com/docs/guides/database/postgres/row-level-security), and [Next.js cookie API](https://nextjs.org/docs/app/api-reference/functions/cookies).

## Application SMS disabled

Application updates use in-app notifications, My Applications tracking, and QR tracking only. The legacy `/api/sms/process` endpoint is a no-op; the application worker exits and the legacy sender refuses every application message regardless of `SMS_ENABLED`. Apply `017_disable_application_sms.sql` to stop database queue triggers, suppress pending jobs, and prevent old workers claiming jobs. Already accepted SMS cannot be recalled. Authentication OTP remains separate; this change does not configure registration verification or Supabase Phone Auth. Existing registration currently creates an email identity without verifying its contact number; registration OTP requires a separate auth change and provider setup. Forgot-password OTP requires a verified Auth phone identity.

## Critical application SMS policy

Supersedes the blanket application SMS shutdown above. Only new client notifications titled `For Revision` or `Ready for Release` may be sent by the authenticated workflow callback, with fixed templates and one SMS job per notification. The staff actor and application visibility are checked; the API never accepts a recipient or free-form message. Set SMS_ENABLED=true and CRITICAL_SMS_ENABLED_AT to the activation timestamp. Older notifications, uncertain/failed/accepted jobs are never automatically resent. Ordinary updates stay in the portal. Keep migration 017 applied to disable blanket queue triggers and legacy worker claims; the API inserts/claims critical jobs directly and also works if the old notification queue trigger is still present. The standalone worker remains disabled. Auth OTP configuration is separate and unchanged. Provider acceptance is not handset-delivery confirmation.


## Personnel account deletion

Municipal Personnel Actions includes Delete Account for Engineering and MPDC. An authorized user manager must supply a 5-1000 character reason and freshly confirm their own administrator password. Self, Admin, Client and privileged-manager targets are rejected server-side. The reason and actor are recorded before Auth deletion; a failed initial audit prevents deletion. Supabase Auth soft deletion is irreversible and preserves profile foreign keys for past evaluations, documents and audit records. Deleted identities are omitted from the personnel list, cannot be reactivated through personnel access, and do not block office-account replacement. This does not erase historical records. Existing JWTs follow their configured expiry; Auth deletion is not a database-wide token blacklist.

Validation: `node --test scripts/personnel-delete.test.cjs scripts/admin-password.test.cjs`. These checks use mocked Auth/admin services and controlled fixtures, not real personnel deletion. No database migration is required.
