// supabase/functions/courier-offer/index.ts
//
// JWT verification ON. Emails around courier job offers:
//   event 'offered'  — caller must be an admin; emails the courier.
//   event 'accepted' / 'declined' — caller must be the job's courier; emails the admin.
// Customer "courier assigned" email is sent separately by courier-notify.

import { createClient } from 'jsr:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const { job_id, event } = await req.json()
    if (!job_id || !['offered', 'accepted', 'declined'].includes(event)) return json({ error: 'job_id and a valid event are required' }, 400)

    const supabaseUser = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const { data: userData, error: userError } = await supabaseUser.auth.getUser()
    if (userError || !userData?.user) return json({ error: 'Not authenticated' }, 401)
    const callerId = userData.user.id

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: job } = await admin.from('courier_jobs').select('*').eq('id', job_id).single()
    if (!job) return json({ error: 'Job not found' }, 404)
    const { data: caller } = await admin.from('profiles').select('is_admin').eq('id', callerId).single()

    if (event === 'offered') {
      if (!caller?.is_admin) return json({ error: 'Not allowed' }, 403)
      if (job.status !== 'offered') return json({ skipped: true })
    } else if (job.courier_id !== callerId) {
      return json({ error: 'Not allowed' }, 403)
    }

    const key = Deno.env.get('RESEND_API_KEY')
    if (!key) return json({ error: 'Email is not configured (missing RESEND_API_KEY)' }, 500)
    const from = Deno.env.get('RESEND_FROM_EMAIL') || 'True Doc Pros <onboarding@resend.dev>'
    const siteUrl = Deno.env.get('SITE_URL') || 'https://truedocpros.com'

    const { data: cp } = await admin.from('profiles').select('full_name').eq('id', job.courier_id).single()
    const { data: cu } = await admin.auth.admin.getUserById(job.courier_id)
    const courierName = cp?.full_name || cu?.user?.email || 'Your courier'

    let route = job.address || ''
    if (job.dropoff_address) {
      const n = Array.isArray(job.stops) ? job.stops.length : 0
      route = `${job.address} → ${n ? `${n} extra stop${n > 1 ? 's' : ''} → ` : ''}${job.dropoff_address}`
    }
    let extra = ''
    if (job.request_id) {
      const { data: r } = await admin.from('courier_requests').select('pickup_date,pickup_window,rush').eq('id', job.request_id).single()
      if (r?.pickup_date) extra += `<br/><strong>Pickup:</strong> ${esc(r.pickup_date)}${r.pickup_window ? ' · ' + esc(r.pickup_window) : ''}`
      if (r?.rush) extra += '<br/><strong>RUSH</strong>'
    }
    const wrap = (heading: string, inner: string, btnLabel: string, href: string) =>
      `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;color:#0F1B33;">
      <h2 style="font-family:Georgia,serif;">${heading}</h2>${inner}
      <p><a href="${href}" style="background:#0B2E6B;color:#fff;padding:10px 20px;border-radius:999px;text-decoration:none;">${btnLabel}</a></p>
      <p style="margin-top:24px;font-size:12px;color:#57616F;">— True Doc Pros</p>
      <div style="text-align:center;margin-top:20px;"><img src="https://truedocpros.com/email-seal.png" width="56" height="56" alt="True Doc Pros" /></div></div>`

    let to: string | undefined
    let subject = ''
    let html = ''
    if (event === 'offered') {
      to = cu?.user?.email
      subject = 'New courier job offer'
      html = wrap('New job offer', `<p>Hi ${esc(courierName.split(' ')[0])},</p><p>You have a new job offer. Please open your courier page to accept or decline it.</p><p><strong>Route:</strong> ${esc(route)}${extra}</p>`, 'View the offer', `${siteUrl}/courier`)
    } else {
      to = Deno.env.get('ADMIN_NOTIFY_EMAIL')
      if (!to) return json({ skipped: true })
      const accepted = event === 'accepted'
      subject = `${courierName} ${accepted ? 'accepted' : 'declined'} a courier job`
      const reason = !accepted && job.decline_reason ? `<p><strong>Reason:</strong> ${esc(job.decline_reason)}</p>` : ''
      const tail = accepted ? '' : '<p>The request is back on the board — offer it to another courier.</p>'
      html = wrap(accepted ? 'Job accepted' : 'Job declined', `<p>${esc(courierName)} ${accepted ? 'accepted' : 'declined'} the job.</p><p><strong>Route:</strong> ${esc(route)}${extra}</p>${reason}${tail}`, 'Open dispatch board', `${siteUrl}/staff/courier-requests`)
    }
    if (!to) return json({ skipped: true })

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to, subject, html }),
    })
    if (!res.ok) return json({ error: `Email failed: ${await res.text()}` }, 500)
    return json({ sent: true })
  } catch (err) {
    return json({ error: String(err instanceof Error ? err.message : err) }, 500)
  }
})
