// supabase/functions/ron-legalize/index.ts
//
// JWT verification ON. After an online notarization is finished:
//   offer — (notary or admin) records the destination country and the notarized PDF the notary
//           uploaded (optional), and emails the client a link to a prefilled apostille /
//           embassy legalization order they pay for.
//   info  — (any signed-in user holding the client's private token) returns the prefill details
//           and a short-lived download link for the notarized PDF.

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
    const authHeader = req.headers.get('Authorization') ?? ''
    const { data: userData } = await admin.auth.getUser(authHeader.replace('Bearer ', ''))
    const user = userData?.user
    if (!user) return json({ error: 'Not signed in.' }, 401)
    const body = await req.json()
    const siteUrl = Deno.env.get('SITE_URL') || 'https://truedocpros.com'

    if (body.action === 'offer') {
      const { data: me } = await admin.from('profiles').select('is_admin, is_notary').eq('id', user.id).maybeSingle()
      if (!me?.is_admin && !me?.is_notary) return json({ error: 'Only the notary or an admin can do this.' }, 403)

      const service = body.service === 'apostille' ? 'apostille' : 'embassy'
      const country = String(body.country ?? '').trim().slice(0, 100)
      if (!country) return json({ error: 'Choose the destination country.' }, 400)

      const { data: r } = await admin.from('ron_requests').select('*').eq('id', body.request_id).maybeSingle()
      if (!r) return json({ error: 'Session not found.' }, 404)
      if (r.status !== 'completed') return json({ error: 'Mark the session completed first.' }, 400)

      let docPath: string | null = null
      if (body.doc_path) {
        docPath = String(body.doc_path)
        if (!docPath.startsWith(`ron-handoff/${r.id}/`)) return json({ error: 'Invalid document.' }, 400)
      }

      await admin.from('ron_requests').update({
        legalization_service: service, legalization_country: country,
        legalization_doc_path: docPath ?? r.legalization_doc_path ?? null,
        legalization_offered_at: new Date().toISOString(),
      }).eq('id', r.id)

      const link = `${siteUrl}/portal/new?ron=${r.tracking_token}`
      const label = service === 'apostille' ? 'apostille' : 'embassy legalization'
      await sendEmail(r.contact_email, `Your document is notarized — next step: ${label}`, `
        <h2 style="font-family:Georgia,serif;">Your document is notarized</h2>
        <p>Hi ${esc(String(r.contact_name).split(' ')[0])}, your online notarization is complete. Because your document is going to <strong>${esc(country)}</strong>, it needs an <strong>${label}</strong> before it can be used there.</p>
        <p>We've started the order for you${docPath || r.legalization_doc_path ? ' and attached your notarized document' : ''}. Log in or create an account, review the details, and pay to get it moving. You don't need to upload anything.</p>
        <p><a href="${link}" style="background:#9A6B0F;color:#fff;padding:10px 20px;border-radius:999px;text-decoration:none;">Continue to ${label}</a></p>`)
      return json({ ok: true })
    }

    if (body.action === 'info') {
      const token = String(body.token ?? '')
      if (token.length < 16) return json({ error: 'Link not found.' }, 404)
      const { data: r } = await admin.from('ron_requests').select('*').eq('tracking_token', token).maybeSingle()
      if (!r || !r.legalization_offered_at) return json({ error: 'This link is no longer valid.' }, 404)
      let fileUrl: string | null = null
      if (r.legalization_doc_path) {
        const { data: s } = await admin.storage.from('client-documents').createSignedUrl(r.legalization_doc_path, 600)
        fileUrl = s?.signedUrl ?? null
      }
      return json({
        contact_name: r.contact_name, contact_phone: r.contact_phone,
        service: r.legalization_service, country: r.legalization_country,
        document_name: r.document_description, file_url: fileUrl,
        file_name: r.legalization_doc_path ? r.legalization_doc_path.split('/').pop() : null,
      })
    }
    return json({ error: 'Unknown action' }, 400)
  } catch (err) {
    return json({ error: String(err instanceof Error ? err.message : err) }, 500)
  }
})
