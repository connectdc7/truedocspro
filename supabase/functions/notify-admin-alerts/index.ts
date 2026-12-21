// supabase/functions/notify-admin-alerts/index.ts
//
// JWT verification OFF; called every minute by pg_cron. Safe to call repeatedly: it emails the owner every row in
// admin_alerts that has no sent_at yet (new paid orders and bookings, refunds, payout problems, contact messages,
// sign-ups, access changes, courier declines). Several alerts that pile up in the same minute go out as ONE email.
// Recipient: ADMIN_NOTIFY_EMAIL secret, else info@truedocpros.com.

import { createClient } from 'jsr:@supabase/supabase-js@2'

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } })
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))

async function sendEmail(to: string, subject: string, inner: string) {
  const key = Deno.env.get('RESEND_API_KEY')
  if (!key) return false
  const from = Deno.env.get('RESEND_FROM_EMAIL') || 'True Doc Pros <onboarding@resend.dev>'
  const html = `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#0F1B33;">${inner}
    <p style="margin-top:24px;font-size:12px;color:#57616F;">— True Doc Pros admin alerts</p></div>`
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to, subject, html }),
  })
  return r.ok
}

Deno.serve(async () => {
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const site = Deno.env.get('SITE_URL') || 'https://truedocpros.com'
    const { data: rows } = await admin.from('admin_alerts').select('*').is('sent_at', null).order('created_at', { ascending: true }).limit(50)
    if (!rows || rows.length === 0) return json({ ok: true, alerts: 0 })

    const to = Deno.env.get('ADMIN_NOTIFY_EMAIL') || 'info@truedocpros.com'
    const n = rows.length
    const items = rows.map((a) => `<li style="margin-bottom:10px;"><strong>${esc(a.title)}</strong>${a.body ? `<br><span style="color:#57616F;">${esc(a.body)}</span>` : ''}${a.link ? `<br><a href="${/^https?:/.test(a.link) ? '' : site}${esc(a.link)}" style="color:#0B2E6B;">${a.kind === 'contact' ? 'Open in alerts' : a.kind === 'stripe' ? 'Open in Stripe' : 'Open and edit'}</a>` : ''}${a.meta?.email ? ` &nbsp;·&nbsp; <a href="mailto:${esc(a.meta.email)}?subject=${encodeURIComponent('Re: your message to True Doc Pros')}" style="color:#0B2E6B;">Reply by email</a>` : ''}</li>`).join('')
    const subject = n === 1 ? rows[0].title : `${n} alerts: ${rows[0].title}`
    const ok = await sendEmail(to, subject, `<h2 style="font-family:Georgia,serif;margin-bottom:8px;">${n === 1 ? 'Alert' : n + ' alerts'}</h2><ul style="padding-left:18px;line-height:1.5;">${items}</ul>`)
    if (ok) await admin.from('admin_alerts').update({ sent_at: new Date().toISOString() }).in('id', rows.map((a) => a.id))
    return json({ ok, alerts: n })
  } catch (err) {
    return json({ error: String(err) }, 500)
  }
})
