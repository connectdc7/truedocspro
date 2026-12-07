// supabase/functions/invite-courier/index.ts
//
// Admin-only (JWT verification ON). Called from the Team page's courier form.
//   - New email: creates the account via generateLink (no Supabase email is
//     sent), then emails the secure setup link through Resend.
//   - Existing account: marks it as a courier and emails a "you've been added" note.
// Either way is_courier is set to true.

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
    const body = await req.json()
    const email = String(body.email ?? '').trim().toLowerCase().slice(0, 200)
    const full_name = String(body.full_name ?? '').trim().slice(0, 120)
    const role: 'courier' | 'notary' = body.role === 'notary' ? 'notary' : 'courier'
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'Please enter a valid email address.' }, 400)

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const authHeader = req.headers.get('Authorization') ?? ''
    const { data: userData } = await admin.auth.getUser(authHeader.replace('Bearer ', ''))
    if (!userData?.user) return json({ error: 'Not authenticated' }, 401)
    const { data: caller } = await admin.from('profiles').select('is_admin').eq('id', userData.user.id).maybeSingle()
    if (!caller?.is_admin) return json({ error: 'Only admins can add team members.' }, 403)

    const siteUrl = Deno.env.get('SITE_URL') || 'https://truedocpros.com'

    const { data: existing } = await admin.from('profiles').select('id, full_name').ilike('email', email).maybeSingle()
    let profileId = existing?.id
    let setupLink: string | null = null

    if (!profileId) {
      const { data: linked, error: linkError } = await admin.auth.admin.generateLink({
        type: 'invite',
        email,
        options: { redirectTo: `${siteUrl}/login`, data: { full_name: full_name || null } },
      })
      if (linkError || !linked?.user) return json({ error: `Could not invite: ${linkError?.message}` }, 400)
      profileId = linked.user.id
      setupLink = linked.properties?.action_link ?? null
    }

    // The handle_new_user trigger creates the profile row; retry briefly if it's slow.
    let updateError = null
    for (let attempt = 0; attempt < 3; attempt++) {
      const { error } = await admin
        .from('profiles')
        
        .update({ ...(role === 'notary' ? { is_notary: true } : { is_courier: true }), ...(full_name && !existing?.full_name ? { full_name } : {}) })
        .eq('id', profileId)
      updateError = error
      if (!error) break
      await new Promise((r) => setTimeout(r, 400))
    }
    if (updateError) return json({ error: `Could not update profile: ${updateError.message}` }, 500)

    const resendKey = Deno.env.get('RESEND_API_KEY')
    let emailed = false
    if (resendKey) {
      const from = Deno.env.get('RESEND_FROM_EMAIL') || 'True Doc Pros <onboarding@resend.dev>'
      const first = esc((full_name || existing?.full_name || '').split(' ')[0] || 'there')
      const required = `
        <div style="margin-top:20px;padding:16px 18px;background:#FDF6E3;border:1px solid #E4C766;border-radius:10px;">
          <p style="margin:0;font-family:monospace;text-transform:uppercase;font-size:11px;letter-spacing:1px;color:#8F6F1E;">Required before your first job</p>
          <p style="margin:8px 0 0;font-size:14px;color:#0F1B33;">Two-step verification is required on every ${role} account.</p>
          <p style="margin:12px 0 0;font-size:13px;color:#0F1B33;">
            1. Log in with your email and password.<br/>
            2. Open <strong>Account</strong> from the menu.<br/>
            3. Click <strong>Set up two-step verification</strong> and scan the QR code with an authenticator app.<br/>
            4. Save the backup codes somewhere safe.
          </p>
        </div>`
      const button = (href: string, label: string) =>
        `<p style="margin-top:24px;"><a href="${href}" style="background:#0B2E6B;color:#fff;padding:10px 20px;border-radius:999px;text-decoration:none;">${label}</a></p>`
      const howItWorks = `
        ${role === 'notary'
          ? `<p>Once you're in, open <strong>Online notary dashboard</strong> from the menu. You'll see your bookings, set your availability, track earnings, and manage your profile and EasyLink.</p>`
          : `<p>Once you're in, open <strong>Courier jobs</strong> from the menu. You'll see the pickups and deliveries assigned to you.
        Tap each status as you go (on my way, picked up, delivered) and add a photo or signature as proof when you hand off.</p>`}`
      const html = `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;color:#0F1B33;">
          <h2 style="font-family:Georgia,serif;">Welcome to the True Doc Pros ${role === 'notary' ? 'notary' : 'courier'} team</h2>
          <p>Hi ${first},</p>
          <p>You've been added as ${role === 'notary' ? 'the online notary' : 'a courier'} for <strong>True Doc Pros</strong>.</p>
          ${setupLink ? button(setupLink, 'Set up your account') : button(`${siteUrl}/login`, 'Log in')}
          ${howItWorks}
          ${required}
          <p style="margin-top:24px;font-size:12px;color:#57616F;">— True Doc Pros</p>
          <div style="text-align:center;margin-top:20px;"><img src="https://truedocpros.com/email-seal.png" width="56" height="56" alt="True Doc Pros" /></div>
        </div>`
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from, to: email,
          subject: setupLink ? `You've been invited to be a True Doc Pros ${role}` : `You've been added as a True Doc Pros ${role}`,
          html,
        }),
      })
      emailed = res.ok
    }

    return json({ success: true, new_account: !existing, emailed, role })
  } catch (err) {
    return json({ error: String(err instanceof Error ? err.message : err) }, 500)
  }
})
