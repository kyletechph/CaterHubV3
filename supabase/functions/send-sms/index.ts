// Supabase "Send SMS" auth hook: Supabase calls this instead of Twilio,
// and we text the 6-digit code through Semaphore (a Philippine SMS provider).
import { Webhook } from 'https://esm.sh/standardwebhooks@1.0.0'

const API_KEY = Deno.env.get('SEMAPHORE_API_KEY') ?? ''
const SENDER_NAME = Deno.env.get('SEMAPHORE_SENDER_NAME') ?? '' // optional; must be approved by Semaphore
const HOOK_SECRET = (Deno.env.get('SEND_SMS_HOOK_SECRET') ?? '').replace('v1,whsec_', '')

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: { http_code: 405, message: 'Method not allowed' } }, 405)

  let data: { user: { phone: string }; sms: { otp: string } }
  try {
    data = new Webhook(HOOK_SECRET).verify(await req.text(), Object.fromEntries(req.headers)) as typeof data
  } catch {
    return json({ error: { http_code: 401, message: 'Invalid hook signature. Check SEND_SMS_HOOK_SECRET.' } }, 401)
  }

  const number = data.user.phone.replace(/^\+/, '') // 639xxxxxxxxx
  const form = new URLSearchParams({
    apikey: API_KEY,
    number,
    message: `Your CaterHub verification code is ${data.sms.otp}. Do not share it with anyone.`,
  })
  if (SENDER_NAME) form.set('sendername', SENDER_NAME)

  const res = await fetch('https://api.semaphore.co/api/v4/messages', { method: 'POST', body: form })
  const text = await res.text()
  if (!res.ok) {
    console.error('Semaphore error', res.status, text)
    return json({ error: { http_code: 500, message: `Semaphore ${res.status}: ${text}` } }, 500)
  }
  return json({})
})
