// supabase/functions/courier-notify/index.ts
//
// Called by the courier app (after each status tap) and by the admin when
// assigning a job. Emails the customer about the job's CURRENT status,
// if they opted in. JWT verification ON (default). The caller must be the
// job's courier or an admin.

import { createClient } from 'jsr:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

const COPY: Record<string, { subject: string; heading: string; body: string }> = {
  assigned: {
    subject: 'A courier has been assigned',
    heading: 'Courier assigned',
    body: 'A courier has been assigned to your package and will head to the pickup soon.',
  },
  en_route: {
    subject: 'Your courier is on the way',
    heading: 'Courier on the way',
    body: 'Your courier is on the way to the pickup address.',
  },
  picked_up: {
    subject: 'Your package has been picked up',
    heading: 'Package picked up',
    body: 'Your courier has your package and is heading to the drop-off address.',
  },
  completed: {
    subject: 'Your package was delivered',
    heading: 'Delivered',
    body: 'Your package has been delivered.',
  },
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const { job_id } = await req.json()
    if (!job_id) return json({ error: 'job_id is required' }, 400)

    const supabaseUser = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const { data: userData, error: userError } = await supabaseUser.auth.getUser()
    if (userError || !userData?.user) return json({ error: 'Not authenticated' }, 401)

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: job } = await admin.from('courier_jobs').select('*').eq('id', job_id).single()
    if (!job || !job.request_id) return json({ skipped: true })

    const { data: caller } = await admin.from('profiles').select('is_admin').eq('id', userData.user.id).single()
    if (job.courier_id !== userData.user.id && !caller?.is_admin) return json({ error: 'Not allowed' }, 403)

    const copy = COPY[job.status]
    if (!copy) return json({ skipped: true })

    const { data: r } = await admin.from('courier_requests').select('*').eq('id', job.request_id).single()
    if (!r || !r.notify_email) return json({ skipped: true })

    let extra = ''
    if (job.status === 'completed') {
      const { data: ev } = await admin
        .from('custody_events')
        .select('recipient_name')
        .eq('job_id', job.id)
        .eq('event', 'completed')
        .order('created_at', { ascending: false })
        .limit(1)
      if (ev?.[0]?.recipient_name) extra = `<p>Received by <strong>${ev[0].recipient_name}</strong>.</p>`
    }

    const key = Deno.env.get('RESEND_API_KEY')
    if (!key) return json({ error: 'Email is not configured (missing RESEND_API_KEY)' }, 500)
    const from = Deno.env.get('RESEND_FROM_EMAIL') || 'True Doc Pros <onboarding@resend.dev>'
    const siteUrl = Deno.env.get('SITE_URL') || 'https://truedocpros.com'
    const html = `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;color:#0F1B33;">
      <h2 style="font-family:Georgia,serif;">${copy.heading}</h2>
      <p>Hi ${r.contact_name.split(' ')[0]},</p><p>${copy.body}</p>${extra}
      <p><strong>Pickup:</strong> ${r.pickup_address}<br/>${(Array.isArray(r.stops) ? r.stops : []).map((s: { address: string }, i: number) => `<strong>Stop ${i + 1}:</strong> ${String(s.address).replace(/[<>&]/g, '')}<br/>`).join('')}<strong>Drop-off:</strong> ${r.dropoff_address}</p>
      <p><a href="${siteUrl}/track/${r.tracking_token}" style="background:#9A6B0F;color:#fff;padding:10px 20px;border-radius:999px;text-decoration:none;">Track your package</a></p>
      <p style="margin-top:24px;font-size:12px;color:#57616F;">— True Doc Pros</p>
      <div style="text-align:center;margin-top:20px;"><img src="https://truedocpros.com/email-seal.png" width="56" height="56" alt="True Doc Pros" /></div></div>`

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: r.contact_email, subject: copy.subject, html }),
    })
    if (!res.ok) return json({ error: `Email failed: ${await res.text()}` }, 500)
    return json({ sent: true })
  } catch (err) {
    return json({ error: String(err instanceof Error ? err.message : err) }, 500)
  }
})
