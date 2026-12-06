// supabase/functions/subscribe-newsletter/index.ts
//
// Public (JWT verification OFF). Verifies Cloudflare Turnstile, then adds the
// email to the subscribers list with the service role. This replaces the
// browser inserting into the table directly, so bots can't flood the list.
// Returns { status: 'new' | 'already' }.

import { createClient } from 'jsr:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const { email, captchaToken } = await req.json()
    const clean = String(email ?? '').trim().toLowerCase().slice(0, 200)
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean)) return json({ error: 'Please enter a valid email address.' }, 400)

    const secretKey = Deno.env.get('TURNSTILE_SECRET_KEY')
    if (secretKey) {
      if (!captchaToken) return json({ error: 'Please complete the verification check.' }, 400)
      const v = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secret: secretKey, response: captchaToken }),
      })
      if (!(await v.json()).success) return json({ error: 'Verification failed — please try again.' }, 400)
    }

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { error } = await admin.from('subscribers').insert({ email: clean })
    if (error && error.code === '23505') return json({ status: 'already', email: clean })
    if (error) return json({ error: error.message }, 500)
    return json({ status: 'new', email: clean })
  } catch (err) {
    return json({ error: String(err instanceof Error ? err.message : err) }, 500)
  }
})
