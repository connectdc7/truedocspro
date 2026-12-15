import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import StaffShell from '../components/StaffShell'
import useDocumentHead from '../lib/useDocumentHead'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../lib/AuthContext'

// The staff landing page: what needs action right now, with one click to the place to do it.
function Card({ to, count, label, hint, tone }) {
  const hot = count > 0
  return (
    <Link to={to} className={`block rounded-2xl border p-5 transition-colors hover:border-[var(--navy)] ${hot && tone === 'urgent' ? 'border-[var(--wax)]/60 bg-[var(--wax)]/5' : 'border-[var(--line)] bg-white/40'}`}>
      <p className={`font-display text-4xl font-semibold ${hot ? 'text-[var(--ink)]' : 'text-[var(--slate)]/60'}`}>{count ?? '–'}</p>
      <p className="mt-1 text-sm font-medium text-[var(--ink)]">{label}</p>
      <p className="mt-0.5 text-xs text-[var(--slate)]">{hint}</p>
    </Link>
  )
}

export default function StaffHome() {
  useDocumentHead({ title: 'Staff home', description: 'Staff home', path: '/staff', noindex: true })
  const { isAdmin, profile, refreshProfile } = useAuth()
  const [alertsOn, setAlertsOn] = useState(true)
  useEffect(() => { if (profile && profile.notify_new_orders === false) setAlertsOn(false) }, [profile])
  async function toggleAlerts(on) {
    setAlertsOn(on)
    const { error } = await supabase.rpc('set_my_order_alerts', { p_on: on })
    if (error) setAlertsOn(!on); else refreshProfile?.()
  }
  const [c, setC] = useState({})

  useEffect(() => {
    let live = true
    async function run() {
      const day = new Date(Date.now() - 24 * 3600 * 1000).toISOString()
      const out = {}
      const count = async (key, q) => { const { count: n, error } = await q; if (!error) out[key] = n ?? 0 }
      await Promise.all([
        (async () => { const { data, error } = await supabase.rpc('open_orders'); if (!error) out.openOrders = (data ?? []).filter((o) => o.payment_status === 'paid').length })(),
        count('newOrders', supabase.from('orders').select('id', { count: 'exact', head: true }).eq('status', 'received').eq('payment_status', 'paid')),
        count('inProcess', supabase.from('orders').select('id', { count: 'exact', head: true }).eq('status', 'in_process')),
        count('unpaidOrders', supabase.from('orders').select('id', { count: 'exact', head: true }).neq('payment_status', 'paid').lt('created_at', day)),
        ...(isAdmin ? [
          count('needCourier', supabase.from('courier_requests').select('id', { count: 'exact', head: true }).eq('status', 'paid')),
          count('activeCouriers', supabase.from('courier_requests').select('id', { count: 'exact', head: true }).in('status', ['assigned', 'en_route', 'picked_up'])),
          count('unpaidCourier', supabase.from('courier_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending_payment').lt('created_at', day)),
          count('notarySessions', supabase.from('ron_requests').select('id', { count: 'exact', head: true }).eq('status', 'booked').gte('slot_start', new Date().toISOString())),
          count('notaryClose', supabase.from('ron_requests').select('id', { count: 'exact', head: true }).eq('status', 'booked').lt('slot_start', new Date(Date.now() - 2 * 3600 * 1000).toISOString())),
        ] : []),
      ])
      if (live) setC(out)
    }
    run()
    return () => { live = false }
  }, [isAdmin])

  const first = (profile?.full_name || '').split(' ')[0]
  return (
    <StaffShell>
      <section className="border-b border-[var(--line)] px-6 pb-8 pt-8">
        <div className="mx-auto max-w-5xl">
          <p className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Staff</p>
          <h1 className="font-display mt-1 text-3xl font-semibold text-[var(--ink)]">{first ? `Welcome back, ${first}` : 'Staff home'}</h1>
          <p className="mt-1 text-sm text-[var(--slate)]">What needs your attention right now.</p>
        </div>
      </section>
      <section className="mx-auto max-w-5xl space-y-8 px-6 py-8">
        <div>
          <h2 className="mb-3 font-mono text-xs uppercase tracking-widest text-[var(--wax)]">Documents</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card to="/staff/orders?view=open" count={c.openOrders} label="Open paid orders" hint="Nobody has taken them yet" tone="urgent" />
            <Card to="/staff/orders" count={c.newOrders} label="New paid orders" hint="Received, not started" tone="urgent" />
            <Card to="/staff/orders" count={c.inProcess} label="In process" hint="Being worked on" />
            <Card to="/staff/orders" count={c.unpaidOrders} label="Unpaid over 24 hours" hint="Follow up with the client" tone="urgent" />
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm text-[var(--slate)]">
            <input type="checkbox" checked={alertsOn} onChange={(e) => toggleAlerts(e.target.checked)} />
            Email me when a new paid order is waiting in the open queue
          </label>
        </div>
        {isAdmin && (
          <>
            <div>
              <h2 className="mb-3 font-mono text-xs uppercase tracking-widest text-[var(--wax)]">Courier</h2>
              <div className="grid gap-4 sm:grid-cols-3">
                <Card to="/staff/courier-requests" count={c.needCourier} label="Paid, waiting for a courier" hint="Approve or reassign" tone="urgent" />
                <Card to="/staff/courier-requests" count={c.activeCouriers} label="Out for delivery" hint="Assigned or in progress" />
                <Card to="/staff/courier-requests" count={c.unpaidCourier} label="Unpaid over 24 hours" hint="Pay link not used" />
              </div>
            </div>
            <div>
              <h2 className="mb-3 font-mono text-xs uppercase tracking-widest text-[var(--wax)]">Online notary</h2>
              <div className="grid gap-4 sm:grid-cols-3">
                <Card to="/notary" count={c.notarySessions} label="Upcoming sessions" hint="Booked and paid" />
                <Card to="/notary" count={c.notaryClose} label="Sessions to close out" hint="Past time, not marked done" tone="urgent" />
              </div>
            </div>
          </>
        )}
      </section>
    </StaffShell>
  )
}
