// supabase/functions/subscriber-already-thanks/index.ts
//
// Called when someone tries to subscribe with an email that's already
// on the list. Instead of a "you're subscribed!" welcome email, sends
// a short thank-you noting how long they've been subscribed, with a
// preview of the 3 most recent posts.

import { createClient } from 'jsr:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { email } = await req.json()
    if (!email) {
      return new Response(JSON.stringify({ error: 'email is required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    const { data: subscriber } = await supabaseAdmin
      .from('subscribers')
      .select('created_at, thanks_sent_at')
      .eq('email', email)
      .maybeSingle()

    // Abuse guard: only for real subscribers, and at most once a day per address.
    if (!subscriber || (subscriber.thanks_sent_at && Date.now() - new Date(subscriber.thanks_sent_at).getTime() < 24 * 3600 * 1000)) {
      return new Response(JSON.stringify({ skipped: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }
    await supabaseAdmin.from('subscribers').update({ thanks_sent_at: new Date().toISOString() }).eq('email', email)

    const since = subscriber?.created_at
      ? new Date(subscriber.created_at).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
      : null

    const resendKey = Deno.env.get('RESEND_API_KEY')
    if (!resendKey) {
      return new Response(JSON.stringify({ error: 'Email is not configured yet (missing RESEND_API_KEY)' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }
    const fromEmail = Deno.env.get('RESEND_FROM_EMAIL') || 'True Doc Pros <onboarding@resend.dev>'
    const siteUrl = Deno.env.get('SITE_URL') || 'https://truedocpros.com'

    const { data: recentPosts } = await supabaseAdmin
      .from('posts')
      .select('title, slug, excerpt')
      .eq('published', true)
      .order('created_at', { ascending: false })
      .limit(3)

    const postsHtml =
      recentPosts && recentPosts.length > 0
        ? `
        <p style="margin-top: 32px; font-family: monospace; text-transform: uppercase; font-size: 11px; letter-spacing: 1px; color: #C9A227;">
          Recent posts to check out
        </p>
        ${recentPosts
          .map(
            (post) => `
          <div style="margin-top: 14px; padding: 14px 16px; border: 1px solid #E1E4EA; border-radius: 10px;">
            <a href="${siteUrl}/blog/${post.slug}" style="color: #0F1B33; font-weight: 600; text-decoration: none;">
              ${post.title}
            </a>
            ${post.excerpt ? `<p style="margin: 6px 0 0; font-size: 13px; color: #57616F;">${post.excerpt}</p>` : ''}
          </div>
        `
          )
          .join('')}
      `
        : ''

    const html = `
      <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; color: #0F1B33;">
        <h2 style="font-family: Georgia, serif;">Thanks for sticking around!</h2>
        <p>You're already subscribed to the True Doc Pros blog${since ? ` — since ${since}` : ''}. We appreciate
        you being here.</p>
        <p style="margin-top: 24px;">
          <a href="${siteUrl}/blog"
             style="background:#0F1B33;color:#fff;padding:10px 20px;border-radius:999px;text-decoration:none;">
            Read the blog
          </a>
        </p>
        ${postsHtml}
        <p style="margin-top:24px;font-size:12px;color:#57616F;">— True Doc Pros</p>
        <div style="text-align:center; margin-top:20px;"><img src="https://truedocpros.com/email-seal.png" width="56" height="56" alt="True Doc Pros" style="display:inline-block;" /></div>
      </div>
    `

    const emailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: fromEmail,
        to: email,
        subject: 'Thanks for being a True Doc Pros blog subscriber',
        html,
      }),
    })

    if (!emailRes.ok) {
      const errText = await emailRes.text()
      return new Response(JSON.stringify({ error: `Email failed to send: ${errText}` }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    return new Response(JSON.stringify({ sent: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
