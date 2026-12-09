// Marks a phone as confirmed in Supabase after Firebase Phone Auth verified the SMS code.
// The browser sends the Firebase ID token; we check it really comes from our Firebase project, then confirm the phone.
// Secret needed: FIREBASE_PROJECT_ID. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { createRemoteJWKSet, jwtVerify } from 'https://esm.sh/jose@5'

const PROJECT = Deno.env.get('FIREBASE_PROJECT_ID') ?? ''
const JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'))
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const jwt = (req.headers.get('Authorization') ?? '').replace('Bearer ', '')
  const { data: { user } } = await admin.auth.getUser(jwt)
  if (!user) return json({ error: 'Please sign in first.' }, 401)

  let idToken = ''
  try {
    idToken = (await req.json()).idToken ?? ''
  } catch { /* handled below */ }

  let phone = ''
  try {
    const { payload } = await jwtVerify(idToken, JWKS, { issuer: `https://securetoken.google.com/${PROJECT}`, audience: PROJECT })
    phone = String(payload.phone_number ?? '')
  } catch {
    return json({ error: 'Phone verification failed. Please try again.' }, 400)
  }
  if (!/^\+639\d{9}$/.test(phone)) return json({ error: 'Only Philippine mobile numbers are allowed.' }, 400)

  const { error } = await admin.auth.admin.updateUserById(user.id, { phone: phone.slice(1), phone_confirm: true })
  if (error) {
    const used = /already|registered|exists|duplicate/i.test(error.message)
    return json({ error: used ? 'This phone number is already used by another account.' : 'Could not save the phone number.' }, 400)
  }
  return json({ ok: true })
})