// Supabase "Send Email" auth hook: Supabase calls this instead of an SMTP server,
// and we send the 6-digit code through an email provider's web API.
// EMAIL_PROVIDER = resend | brevo | mailjet | smtp2go | sendgrid
import { Webhook } from 'https://esm.sh/standardwebhooks@1.0.0'

const env = (k: string) => Deno.env.get(k) ?? ''
const PROVIDER = env('EMAIL_PROVIDER') || 'resend'
const SENDER_EMAIL = env('SENDER_EMAIL')
const SENDER_NAME = env('SENDER_NAME') || 'CaterHub'
const HOOK_SECRET = env('SEND_EMAIL_HOOK_SECRET').replace('v1,whsec_', '')

const COPY: Record<string, { subject: string; title: string }> = {
  signup: { subject: 'Your CaterHub verification code', title: 'Confirm your CaterHub account' },
  recovery: { subject: 'Your CaterHub password reset code', title: 'Reset your password' },
  magiclink: { subject: 'Your CaterHub login code', title: 'Log in to CaterHub' },
  email_change: { subject: 'Confirm your new email', title: 'Confirm your new email' },
  reauthentication: { subject: 'Your CaterHub confirmation code', title: 'Confirm it is you' },
  invite: { subject: 'You are invited to CaterHub', title: 'Join CaterHub' },git status
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const post = (url: string, headers: Record<string, string>, body: unknown) =>
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) })

function send(to: string, subject: string, html: string): Promise<Response> {
  const from = { email: SENDER_EMAIL, name: SENDER_NAME }
  switch (PROVIDER) {
    case 'brevo':
      return post('https://api.brevo.com/v3/smtp/email', { 'api-key': env('BREVO_API_KEY') }, { sender: from, to: [{ email: to }], subject, htmlContent: html })
    case 'mailjet':
      return post(
        'https://api.mailjet.com/v3.1/send',
        { Authorization: 'Basic ' + btoa(`${env('MAILJET_API_KEY')}:${env('MAILJET_API_SECRET')}`) },
        { Messages: [{ From: { Email: from.email, Name: from.name }, To: [{ Email: to }], Subject: subject, HTMLPart: html }] },
      )
    case 'smtp2go':
      return post('https://api.smtp2go.com/v3/email/send', { 'X-Smtp2go-Api-Key': env('SMTP2GO_API_KEY') }, { sender: `${from.name} <${from.email}>`, to: [to], subject, html_body: html })
    case 'sendgrid':
      return post('https://api.sendgrid.com/v3/mail/send', { Authorization: `Bearer ${env('SENDGRID_API_KEY')}` }, { personalizations: [{ to: [{ email: to }] }], from, subject, content: [{ type: 'text/html', value: html }] })
    default:
      return post('https://api.resend.com/emails', { Authorization: `Bearer ${env('RESEND_API_KEY')}` }, { from: `${from.name} <${from.email}>`, to: [to], subject, html })
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: { http_code: 405, message: 'Method not allowed' } }, 405)

  let data: { user: { email: string }; email_data: { token: string; email_action_type: string } }
  try {
    data = new Webhook(HOOK_SECRET).verify(await req.text(), Object.fromEntries(req.headers)) as typeof data
  } catch {
    return json({ error: { http_code: 401, message: 'Invalid hook signature. Check SEND_EMAIL_HOOK_SECRET.' } }, 401)
  }

  const { user, email_data } = data
  const c = COPY[email_data.email_action_type] ?? COPY.signup
  const html = `<div style="font-family:Arial,sans-serif;max-width:420px;margin:auto;padding:24px">
<h2 style="margin:0 0 12px">${c.title}</h2>
<p style="color:#555;margin:0 0 16px">Your verification code is:</p>
<p style="font-size:34px;letter-spacing:8px;font-weight:700;margin:0 0 16px">${email_data.token}</p>
<p style="color:#777;font-size:13px">It expires soon. If you did not request this, ignore this email.</p></div>`

  const res = await send(user.email, c.subject, html)
  if (!res.ok) {
    const t = await res.text()
    console.error(PROVIDER, 'error', res.status, t)
    return json({ error: { http_code: 500, message: `${PROVIDER} ${res.status}: ${t}` } }, 500)
  }
  return json({})
})
