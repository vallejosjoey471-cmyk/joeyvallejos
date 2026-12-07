# Client registration OTP (TextBee)

Apply `supabase/migrations/022_registration_otp.sql` in the existing project's Supabase SQL Editor before deploying the registration update. This is an additive migration; existing users remain unchanged.

Production environment:
- `SMS_PROVIDER=textbee`
- `TEXTBEE_API_KEY`
- `TEXTBEE_DEVICE_ID`
- Preferred `TEXTBEE_SIM_SLOT_INDEX`: 0 for SIM 1, 1 for SIM 2. Production gateway Globe SIM is in slot index 1.
- Legacy `TEXTBEE_SIM_SUBSCRIPTION_ID`: actual Android subscription ID; ignored when a slot index is configured.
- Existing `SUPABASE_AUTH_ADMIN_KEY`, Supabase URL and public key.

Registration OTP is sent only when the user explicitly requests it. It is separate from the application-status SMS queue and does not use `CRITICAL_SMS_ENABLED_AT`. The latter still controls application notifications.

Flow:
1. Complete registration details and select Send verification code.
2. A six-digit code is queued through TextBee; no account exists yet.
3. Enter the code. The backend atomically consumes the database challenge before creating the confirmed phone identity and client profile.
4. Sign in normally. Existing accounts do not need to register again.

Controls:
- Five-minute expiry; five verification attempts per challenge.
- Sixty-second resend cooldown; five requests per phone/hour, ten per IP/hour, sixty total/hour.
- Resending invalidates older challenges.
- HMAC-protected codes and registration binding; no plaintext passwords or OTPs stored in the database.
- Single-use verification; modifying registration details invalidates the challenge.
- Private OTP table and service-role-only RPCs.
- Direct public Auth sign-up does not create a usable application profile.
- Staff provisioning must set protected `app_metadata.provisioned_by`; updated staff scripts and admin personnel API do this.
- Failed or uncertain SMS requests invalidate the pending challenge; no automatic SMS retries.
- On account-creation failure after verification, request a new code. Check whether an account was created before retrying if the browser connection was interrupted.

Test with a new, controlled phone number. Do not use an existing registered phone number or send unsolicited test messages. Verify correct/wrong/expired/reused codes, resend cooldown and no login/account creation before verification. Confirm handset receipt separately from TextBee queue acceptance.

Automated checks:
`node --test scripts/registration-otp.test.mjs scripts/sms-provider.test.mjs`
`node scripts/test-db.mjs`
`node scripts/client-workspace.test.cjs`
`node node_modules/typescript/bin/tsc --noEmit --incremental false`
