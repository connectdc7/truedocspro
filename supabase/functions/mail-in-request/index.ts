// supabase/functions/mail-in-request/index.ts
//
// JWT verification ON. Called right after a client submits an order with "I'll mail in my
// notarized original". Emails the client the mailing address and instructions (when an address
// is saved in the admin settings) or tells them it is coming, and alerts the team either way.

import { createClient } from 'jsr:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))

async function sendEmail(to: string, subject: string, inner: string) {
  const key = Deno.env.get('RESEND_API_KEY')
  if (!key) return
  const from = Deno.env.get('RESEND_FROM_EMAIL') || 'True Doc Pros <onboarding@resend.dev>'
  const html = `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;color:#0F1B33;">${inner}
    <p style="margin-top:24px;font-size:12px;color:#57616F;">— True Doc Pros</p>
    <div style="text-align:center;margin-top:20px;"><img src="https://truedocpros.com/email-seal.png" width="56" height="56" alt="True Doc Pros" /></div></div>`
  await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to, subject, html }),
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: userData } = await admin.auth.getUser((req.headers.get('Authorization') ?? '').replace('Bearer ', ''))
    const user = userData?.user
    if (!user) return json({ error: 'Not signed in.' }, 401)
    const { order_ids } = await req.json()
    const ids = Array.isArray(order_ids) ? order_ids.slice(0, 20) : []
    if (ids.length === 0) return json({ error: 'No orders.' }, 400)

    // Only this client's own mail-in orders that haven't been announced yet
    const { data: orders } = await admin.from('orders').select('id, document_name, contact_name, service, destination_country')
      .in('id', ids).eq('user_id', user.id).eq('mail_in', true).eq('mail_in_notified', false)
    if (!orders || orders.length === 0) return json({ ok: true, sent: false })
    await admin.from('orders').update({ mail_in_notified: true }).in('id', orders.map((o) => o.id))

    const { data: ps } = await admin.from('platform_settings').select('mail_in_address').eq('id', 1).single()
    const address = String(ps?.mail_in_address ?? '').trim()
    const first = String(orders[0].contact_name || '').split(' ')[0] || 'there'
    const docs = orders.map((o) => `<li>${esc(o.document_name)}</li>`).join('')
    const siteUrl = Deno.env.get('SITE_URL') || 'https://truedocpros.com'

    await sendEmail(user.email!, address ? 'Where to mail your notarized document' : 'We received your mail-in request', `
      <h2 style="font-family:Georgia,serif;">${address ? 'Mail your notarized document' : 'Mail-in request received'}</h2>
      <p>Hi ${esc(first)}, we received your request to mail in your notarized original for:</p>
      <ul>${docs}</ul>
      ${address
        ? `<p><strong>Mail it to:</strong></p><p style="white-space:pre-line;background:#F4EFE3;padding:12px;border-radius:8px;">${esc(address)}</p>
           <p>Please write your name and the document name on the outside of the envelope, and use a trackable service. We'll start processing as soon as it arrives, and you can follow progress in your portal.</p>`
        : `<p>We'll email you the mailing address and instructions shortly. Please don't mail anything until you have that email.</p>`}
      <p><a href="${siteUrl}/portal" style="background:#9A6B0F;color:#fff;padding:10px 20px;border-radius:999px;text-decoration:none;">Open my portal</a></p>`)

    await sendEmail(Deno.env.get('ADMIN_NOTIFY_EMAIL') || 'info@truedocpros.com', `Mail-in request — ${orders[0].contact_name}`, `
      <h2 style="font-family:Georgia,serif;">New mail-in request</h2>
      <p>${esc(orders[0].contact_name)} (${esc(user.email)}) wants to mail in a notarized original for ${esc(orders[0].service)}${orders[0].destination_country ? ' to ' + esc(orders[0].destination_country) : ''}:</p>
      <ul>${docs}</ul>
      <p>${address ? 'They were sent the mailing address automatically.' : '<strong>No mailing address is saved yet, so they were told it is coming. Send it to them, or add it under Payments &amp; fees → Mailing address so it goes out automatically.</strong>'}</p>`)
    return json({ ok: true, sent: true, address_sent: Boolean(address) })
  } catch (err) {
    return json({ error: String(err instanceof Error ? err.message : err) }, 500)
  }
})
