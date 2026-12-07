# Office-transfer SMS setup

1. Apply `supabase/migrations/007_office_sms.sql` after migration 006 in Supabase SQL Editor.
2. Choose your existing SMS provider. Put its credentials in ignored `.env.local`, never in browser code or a NEXT_PUBLIC variable.

Semaphore:
```
SMS_PROVIDER=semaphore
SEMAPHORE_API_KEY=your-private-key
SEMAPHORE_SENDER_NAME=your-approved-sender-name
```

Twilio:
```
SMS_PROVIDER=twilio
TWILIO_ACCOUNT_SID=your-account-sid
TWILIO_AUTH_TOKEN=your-private-token
TWILIO_FROM_NUMBER=your-enabled-sender
```
Alternatively set TWILIO_MESSAGING_SERVICE_SID instead of TWILIO_FROM_NUMBER.

The worker uses SUPABASE_SMS_SERVICE_KEY, falling back to the existing server-only SUPABASE_AUTH_ADMIN_KEY. This must be a trusted Supabase service/secret key. Never use it in client code.

3. Run `npm.cmd run sms:worker` in a separate terminal. Keep it running alongside the web server. For hosted operation, run this worker as a persistent supervised Node process with the same server-only environment variables. The website alone does not drain the queue.
4. Perform one office transfer on an application with a phone number controlled by the tester. Check the received SMS and the provider dashboard. SMS sending uses the provider account's credits. No real SMS has been sent during automated validation.

The database transaction creates one job per office/status-history event. It uses `applications.applicant.contact_number`, normalized to +639XXXXXXXXX; an invalid number is recorded as invalid_number and is never sent. There is no historical backfill. Parallel submission queues notifications for both Engineering and MPDC. Draft saves and repeat evaluations at the same office do not send transfer messages. Ready-for-release and physical release create dedicated messages.

The worker claims each pending job atomically so multiple workers cannot send the same queued job concurrently. Network timeouts and interrupted attempts become unknown because the provider might already have accepted the SMS. Failed/unknown jobs are not retried automatically. Inspect provider records before any manual retry to avoid duplicate text messages. Pending jobs remain queued while the worker is stopped or credentials are absent. Missing credentials fail startup rather than pretending an SMS was sent.

`accepted` means the provider accepted the request; it is not confirmation of delivery to the client's phone. Delivery receipts are not integrated. Check the provider dashboard for delivery outcome. The worker logs only job IDs and result states, not phone numbers, message content, or secrets.

Validation: `npm.cmd run test:sms`, `npm.cmd run test:db`, and `npm.cmd run typecheck`.

Provider documentation:
- https://api.semaphore.co/docs
- https://www.twilio.com/docs/messaging/api/message-resource

## PhilSMS

Use these server-only settings in `.env.local` to choose PhilSMS instead:
```
SMS_PROVIDER=philsms
PHILSMS_API_TOKEN=your-private-api-token
PHILSMS_SENDER_ID=your-active-approved-sender-id
```
Get the token from your PhilSMS dashboard and use an active sender ID permitted by that account. Do not put credentials in chat, screenshots, public source files, or NEXT_PUBLIC variables. Existing database migration 007 and the queue remain unchanged. Stop the old worker with Ctrl+C, then restart `npm.cmd run sms:worker` to load the new configuration. The startup message should identify `philsms`. Provider credits and a live delivery test are still needed.

The adapter uses the official endpoint `https://app.philsms.com/api/v3/sms/send`, bearer authentication and JSON recipient/sender_id/type/message fields. The response status `success` is recorded as provider acceptance, not proof of phone delivery. Check PhilSMS message reports for the actual result.

Official API documentation: https://app.philsms.com/developers/documentation

## Web notifications only (current setup)

Keep `SMS_ENABLED=false` in `.env.local`. SMS sending is disabled even if someone starts the worker. In-app notifications and unread badges continue to work without SMS credits. If migration 007 is installed, future SMS jobs remain pending in the database; otherwise web notifications still work independently.

To check: perform an office transfer, open the affected client's account in a separate browser session, and open Notifications or the bell. The new office/status should appear. Opening Notifications marks the loaded messages read and clears the unread badge. Use the refresh button if the real-time connection is unavailable.

When ready for real SMS, configure the provider and credits, review old pending jobs (they may refer to an earlier office), set `SMS_ENABLED=true`, and restart the worker. Enabling the worker drains the existing pending queue as well as new jobs; do not enable it until that queue has been reviewed.
