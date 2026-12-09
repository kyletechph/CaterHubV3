# Email + SMS verification setup

Sign-up needs a code sent to the email and a code texted to the phone. Do these once in Supabase.

## 1. Email code
1. Authentication → Providers → Email: keep **Confirm email** ON.
2. Authentication → Emails → **Confirm signup**: make sure the body contains `{{ .Token }}`.
   Example body:
   ```html
   <h2>Confirm your CaterHub account</h2>
   <p>Your verification code is:</p>
   <h1>{{ .Token }}</h1>
   <p>It expires soon. If you did not sign up, ignore this email.</p>
   ```
3. Supabase's built-in email sender is limited to a few emails per hour. For real use, add your own SMTP under Authentication → Emails → SMTP Settings (Resend, Brevo, Gmail SMTP).

## 2. SMS code (Twilio)
1. Authentication → Providers → Phone: enable it, SMS provider = Twilio, keep **Enable phone confirmations** ON.
2. From the Twilio Console, copy:
   - Account SID (starts with `AC`) and Auth Token: Dashboard → Account Info
   - Message Service SID (starts with `MG`): Messaging → Services → create one and add a sender number
3. Leave Content SID empty. Set SMS OTP Expiry to 300 seconds. Save.
4. Twilio trial accounts only text numbers verified in Twilio (Phone Numbers → Verified Caller IDs). Upgrade the account to text any customer.
5. Never put the Twilio secrets in `.env` or the app code.

## 3. Test without Twilio
In the same Phone panel, add under **Test phone numbers and OTPs**:
```
639171234567=123456
```
Sign up with `0917 123 4567`, then enter `123456` as the SMS code. No SMS is sent or charged.
The email code is always real, so use an inbox you can open.

## 4. Check it works
Run the OTP cases in `TEST_CASES.csv` (TC-33 to TC-44).

## 5. Send codes without SMTP and without Twilio (two small Supabase functions)
Both are Supabase auth hooks. Supabase calls the function, the function calls the provider's web API.
Files: `supabase/functions/send-email/index.ts` (email) and `supabase/functions/send-sms/index.ts` (SMS).

### Email (`send-email`): pick ONE provider (EMAIL_PROVIDER secret)
| EMAIL_PROVIDER | Sends to anyone without a domain? | Secrets to add |
|---|---|---|
| `smtp2go` | Yes, after verifying one sender email | `SMTP2GO_API_KEY`, `SENDER_EMAIL` |
| `mailjet` | Yes, after verifying one sender email | `MAILJET_API_KEY`, `MAILJET_API_SECRET`, `SENDER_EMAIL` |
| `brevo` | Yes, after verifying one sender email | `BREVO_API_KEY` (API key, not SMTP key), `SENDER_EMAIL` |
| `resend` | No: only your own email until a domain is verified | `RESEND_API_KEY`, `SENDER_EMAIL` |
| `sendgrid` | Yes, after sender verification (trial only) | `SENDGRID_API_KEY`, `SENDER_EMAIL` |
Always also set `SEND_EMAIL_HOOK_SECRET`. Mail from a Gmail address may land in Spam; a domain gives the best delivery.

#### Older notes (Resend or Brevo only)
1. Resend: resend.com → API Keys → Create. Free plan. Without your own domain, Resend only delivers to the email you registered with (use `onboarding@resend.dev` as sender). To email any customer you must verify a domain.
   Brevo alternative: set `EMAIL_PROVIDER=brevo` and use a Brevo API key (not the SMTP key).
2. Supabase → Edge Functions → Deploy a new function (Via Editor), name `send-email`, paste the file, Deploy. Details → **Verify JWT** OFF.
3. Authentication → Auth Hooks → **Send Email** → Supabase Edge Function → `send-email` → Generate secret → copy → Create.
4. Edge Functions → Secrets: `EMAIL_PROVIDER` (`resend` or `brevo`), `RESEND_API_KEY` (or `BREVO_API_KEY`), `SENDER_EMAIL`, `SEND_EMAIL_HOOK_SECRET` (full `v1,whsec_...`).

### SMS (`send-sms`), provider = Semaphore (Philippines)
1. semaphore.co → sign up → buy a small credit → Account → copy the **API key**.
2. Deploy a second function named `send-sms` the same way, Verify JWT OFF.
3. Authentication → Auth Hooks → **Send SMS** → Supabase Edge Function → `send-sms` → Generate secret → copy → Create.
4. Secrets: `SEMAPHORE_API_KEY`, `SEND_SMS_HOOK_SECRET` (full `v1,whsec_...`), optional `SEMAPHORE_SENDER_NAME`.
5. Keep Authentication → Providers → Phone enabled. The hook replaces Twilio, so no Twilio fields are needed.
6. Free testing: add a number under "Test phone numbers and OTPs" (section 3).

Then delete the test user and sign up again.

## 6. Demo mode (no email or SMS provider needed, local testing only)
1. Supabase → Authentication → Providers → Email: turn **Confirm email OFF**.
2. Phone provider enabled, and under "Test phone numbers and OTPs" add `639171234567=123456`.
3. In `.env` add `VITE_DEMO_VERIFY=true`, then restart `npm run dev`.
4. Sign up with any email and the phone `0917 123 4567`. No email code is asked; enter `123456` as the SMS code.
This skips real email verification. Remove the flag and turn Confirm email back ON before going live.

## 7. Continue with Google (no email code needed)
Google already verified the email, so only the phone code is asked.
1. Run `supabase/security/google_profile_patch.sql` once in Supabase → SQL Editor.
2. Google Cloud Console: create a project → OAuth consent screen (External; add yourself under Test users) → Credentials → OAuth client ID (Web application).
   Authorized redirect URI: `https://YOUR-PROJECT.supabase.co/auth/v1/callback`. Copy the Client ID and Client Secret.
3. Supabase → Authentication → Sign In / Providers → Google: turn on, paste both, save.
4. Supabase → Authentication → URL Configuration: Site URL `https://caterhub-001.web.app`; Redirect URLs `https://caterhub-001.web.app/**` and `http://localhost:5173/**`.
5. The phone code still needs an SMS sender: the test number (section 3), Semaphore or Twilio (section 5).
Flow: Continue with Google → pick role + mobile number + consent → SMS code → account ready.

## 8. Free real SMS with Firebase (no Twilio, no Semaphore)
Firebase Phone Auth texts the code; Supabase confirms the phone through `supabase/functions/confirm-phone`.
The Spark (free) plan has a small daily SMS quota, so check Firebase console → Authentication → Usage.
1. Firebase console → Authentication → Get started → Sign-in method → **Phone** → Enable → Save.
2. Authentication → Settings → **SMS region policy**: allow the Philippines (PH).
3. Authentication → Settings → Authorized domains: `localhost` and `caterhub-001.web.app` must be listed.
4. Project settings → General → Your apps → add a **Web app** if there is none. Copy apiKey, authDomain, projectId, appId into `.env` as `VITE_FIREBASE_*` (see `.env.example`).
5. Supabase → Edge Functions → deploy `confirm-phone` (paste `supabase/functions/confirm-phone/index.ts`), **Verify JWT OFF**.
6. Edge Functions → Secrets: add `FIREBASE_PROJECT_ID` (e.g. `caterhub-001`).
7. Keep Supabase Authentication → Providers → Phone enabled.
8. `npm install`, restart `npm run dev`, rebuild and redeploy to Firebase Hosting.
Free fake testing: Firebase → Authentication → Sign-in method → Phone → "Phone numbers for testing".
Without the `VITE_FIREBASE_*` values the app keeps using Supabase SMS (test numbers, Semaphore or Twilio).
