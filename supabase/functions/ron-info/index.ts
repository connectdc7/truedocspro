// supabase/functions/ron-info/index.ts
//
// Public (JWT verification OFF). Returns what the /online-notary page needs:
// the notary's public profile, the price, the open booking slots and the filled ones.
// Never returns the EasyLink key.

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
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: s } = await admin.from('ron_settings').select('*').eq('id', 1).single()
    const { data: p } = await admin.from('ron_profile').select('*').eq('id', 1).single()
    if (!s) return json({ accepting: false })

    const today = new Date().toISOString().slice(0, 10)
    const commissionOk = !p?.commission_expires || p.commission_expires >= today
    const accepting = Boolean(s.accepting_bookings && s.easylink_api_key && commissionOk)

    let slots: string[] = []
    let filled: string[] = []
    if (accepting) {
      const { data } = await admin.rpc('ron_slot_grid')
      const grid = (data ?? []) as { slot_start: string; taken: boolean }[]
      slots = grid.filter((r) => !r.taken).map((r) => r.slot_start).slice(0, 800)
      filled = grid.filter((r) => r.taken).map((r) => r.slot_start).slice(0, 800)
    }

    return json({
      accepting,
      notary_fee_cents: s.notary_fee_cents,
      service_fee_cents: s.service_fee_cents,
      total_cents: s.notary_fee_cents + s.service_fee_cents,
      slot_minutes: s.slot_minutes,
      profile: p
        ? {
            display_name: p.display_name,
            bio: p.bio,
            commission_number: p.commission_number,
            commission_expires: p.commission_expires,
            remote_registered: p.remote_registered,
            platform: p.platform,
          }
        : null,
      slots,
      filled,
    })
  } catch (err) {
    return json({ error: String(err instanceof Error ? err.message : err) }, 500)
  }
})
