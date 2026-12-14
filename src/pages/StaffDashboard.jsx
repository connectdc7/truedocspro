import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import StaffShell from '../components/StaffShell'
import { useAuth } from '../lib/AuthContext'
import { supabase } from '../lib/supabaseClient'
import OpenOrders from '../components/OpenOrders'

const SERVICE_LABEL = { notary: 'Notary', apostille: 'Apostille', embassy: 'Embassy legalization' }
const STATUS_LABEL = { received: 'Received', in_process: 'In process', ready: 'Ready', shipped: 'Shipped / Returned' }
const TABS = ['all', 'received', 'in_process', 'ready', 'shipped']

export default function StaffDashboard() {
  const { isAdmin } = useAuth()
  const [orders, setOrders] = useState([])
  const [staffList, setStaffList] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('all')
  const [search, setSearch] = useState('')
  const [fService, setFService] = useState('')
  const [fPay, setFPay] = useState('')
  const [fAssignee, setFAssignee] = useState('')
  const [fCountry, setFCountry] = useState('')
  const [sort, setSort] = useState('newest')
  const [params] = useSearchParams()
  const [view, setView] = useState(params.get('view') === 'open' ? 'open' : 'mine')
  const [openCount, setOpenCount] = useState(null)

  useEffect(() => {
    load()
    loadStaffList()
    supabase.rpc('open_orders').then(({ data }) => setOpenCount((data ?? []).length))
  }, [])

  async function load() {
    setLoading(true)
    const { data, error } = await supabase
      .from('orders')
      .select('*, profiles:user_id (email), assignee:assigned_to (id, email, full_name)')
      .order('created_at', { ascending: false })
    if (error) setError(error.message)
    else setOrders(data)
    setLoading(false)
  }

  async function loadStaffList() {
    const { data } = await supabase
      .from('profiles')
      .select('id, email, full_name')
      .eq('is_staff', true)
      .order('full_name', { ascending: true })
    setStaffList(data ?? [])
  }

  const assignOrder = async (orderId, staffId) => {
    const { error } = await supabase
      .from('orders')
      .update({ assigned_to: staffId || null })
      .eq('id', orderId)
    if (!error) {
      const assignee = staffId ? staffList.find((s) => s.id === staffId) : null
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, assigned_to: staffId || null, assignee } : o)))
    }
  }

  const countries = useMemo(() => [...new Set(orders.map((o) => o.destination_country).filter(Boolean))].sort(), [orders])

  const filtered = useMemo(() => {
    let list = orders
    if (tab !== 'all') list = list.filter((o) => o.status === tab)
    if (fService) list = list.filter((o) => o.service === fService)
    if (fPay) list = list.filter((o) => (fPay === 'paid' ? o.payment_status === 'paid' : o.payment_status !== 'paid'))
    if (fAssignee) list = list.filter((o) => (fAssignee === 'none' ? !o.assigned_to : o.assigned_to === fAssignee))
    if (fCountry) list = list.filter((o) => o.destination_country === fCountry)
    if (search.trim()) {
      const q = search.trim().toLowerCase().replace(/^#/, '')
      list = list.filter(
        (o) =>
          o.document_name?.toLowerCase().includes(q) ||
          o.profiles?.email?.toLowerCase().includes(q) ||
          o.contact_name?.toLowerCase().includes(q) ||
          o.company_name?.toLowerCase().includes(q) ||
          o.destination_country?.toLowerCase().includes(q) ||
          String(o.order_number || '').toLowerCase().includes(q.replace(/^#/, '')) || String(o.id).toLowerCase().startsWith(q)
      )
    }
    const sorted = [...list]
    if (sort === 'oldest') sorted.sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
    if (sort === 'needed') sorted.sort((a, b) => (a.needed_by_date || '9999').localeCompare(b.needed_by_date || '9999'))
    return sorted
  }, [orders, tab, search, fService, fPay, fAssignee, fCountry, sort])

  const counts = useMemo(() => {
    const c = { all: orders.length, received: 0, in_process: 0, ready: 0, shipped: 0 }
    orders.forEach((o) => { c[o.status] = (c[o.status] || 0) + 1 })
    return c
  }, [orders])

  return (
    <StaffShell>
      <section className="border-b border-[var(--line)] px-6 pt-6 pb-10 sm:pt-10">
        <div className="mx-auto max-w-6xl">
          <p className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Staff</p>
          <h1 className="font-display mt-1 text-3xl font-semibold text-[var(--ink)]">Orders</h1>
          <div className="mt-4 flex flex-wrap gap-2" role="tablist">
            {[['mine', isAdmin ? 'All orders' : 'My orders'], ['open', `Open orders${openCount != null ? ` (${openCount})` : ''}`]].map(([v, l]) => (
              <button type="button" role="tab" aria-selected={view === v} key={v} onClick={() => setView(v)}
                className={`rounded-full px-5 py-2 text-sm font-medium transition-colors ${view === v ? 'bg-[var(--navy)] text-[var(--parchment)]' : 'border border-[var(--line)] text-[var(--ink)] hover:border-[var(--wax)]'}`}>{l}</button>
            ))}
          </div>
        </div>
      </section>

      {view === 'open' && <OpenOrders onCountChange={setOpenCount} />}

      {view === 'mine' && <section className="mx-auto max-w-6xl px-6 py-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            {TABS.map((t) => (
              <button type="button"
                key={t}
                onClick={() => setTab(t)}
                className={`rounded-full px-4 py-2 font-mono text-xs uppercase tracking-wide transition-colors ${
                  tab === t
                    ? 'bg-[var(--navy)] text-[var(--parchment)]'
                    : 'border border-[var(--line)] text-[var(--slate)] hover:border-[var(--wax)]'
                }`}
              >
                {t === 'all' ? 'All' : STATUS_LABEL[t]} ({counts[t] ?? 0})
              </button>
            ))}
          </div>
          <input
            type="text"
            placeholder="Search name, email, country or order number…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full max-w-xs rounded-lg border border-[var(--line)] bg-white/60 px-4 py-2.5 text-sm outline-none focus:border-[var(--wax)]"
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <select aria-label="Service" value={fService} onChange={(e) => setFService(e.target.value)} className="rounded-lg border border-[var(--line)] bg-white/70 px-3 py-2 text-sm outline-none focus:border-[var(--wax)]">
            <option value="">All services</option>
            <option value="apostille">Apostille</option>
            <option value="embassy">Embassy legalization</option>
            <option value="notary">Notary</option>
          </select>
          <select aria-label="Payment" value={fPay} onChange={(e) => setFPay(e.target.value)} className="rounded-lg border border-[var(--line)] bg-white/70 px-3 py-2 text-sm outline-none focus:border-[var(--wax)]">
            <option value="">Paid and unpaid</option>
            <option value="paid">Paid</option>
            <option value="unpaid">Unpaid</option>
          </select>
          <select aria-label="Country" value={fCountry} onChange={(e) => setFCountry(e.target.value)} className="rounded-lg border border-[var(--line)] bg-white/70 px-3 py-2 text-sm outline-none focus:border-[var(--wax)]">
            <option value="">All countries</option>
            {countries.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select aria-label="Assigned to" value={fAssignee} onChange={(e) => setFAssignee(e.target.value)} className="rounded-lg border border-[var(--line)] bg-white/70 px-3 py-2 text-sm outline-none focus:border-[var(--wax)]">
            <option value="">Anyone</option>
            <option value="none">Unassigned</option>
            {staffList.map((m) => <option key={m.id} value={m.id}>{m.full_name || m.email}</option>)}
          </select>
          <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)} className="rounded-lg border border-[var(--line)] bg-white/70 px-3 py-2 text-sm outline-none focus:border-[var(--wax)]">
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="needed">Needed soonest</option>
          </select>
          {(fService || fPay || fAssignee || fCountry || search) && (
            <button type="button" onClick={() => { setFService(''); setFPay(''); setFAssignee(''); setFCountry(''); setSearch('') }} className="text-sm text-[var(--wax)] hover:underline">Clear filters</button>
          )}
          <span className="ml-auto font-mono text-xs text-[var(--slate)]">{filtered.length} shown</span>
        </div>

        {loading && <p className="mt-8 font-mono text-sm text-[var(--slate)]">Loading…</p>}
        {error && <p className="mt-8 text-sm text-[var(--wax)]">{error}</p>}

        {!loading && filtered.length === 0 && (
          <p className="mt-8 font-mono text-sm text-[var(--slate)]">No documents match.</p>
        )}

        <div className="mt-8 overflow-x-auto rounded-xl border border-[var(--line)]">
          <table className="w-full text-left text-sm">
            <thead className="bg-[var(--parchment-dim)] font-mono text-xs uppercase tracking-wide text-[var(--slate)]">
              <tr>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Client</th>
                <th className="px-4 py-3">Document</th>
                <th className="px-4 py-3">Service</th>
                <th className="px-4 py-3">Country</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Assigned to</th>
                <th className="px-4 py-3">Requested completion</th>
                <th className="px-4 py-3">Submitted</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((o) => (
                <tr
                  key={o.id}
                  className={`border-t border-[var(--line)] transition-colors ${
                    o.completed ? 'bg-[var(--complete-bg)] hover:bg-[var(--complete-bg)]' : 'hover:bg-white/40'
                  }`}
                >
                  <td className="px-4 py-3 font-mono text-xs">
                    <Link to={`/staff/orders/${o.id}`} className="font-medium text-[var(--wax)] underline-offset-2 hover:underline">{o.order_number}</Link>
                  </td>
                  <td className="px-4 py-3">
                    <Link to={`/staff/orders/${o.id}`} className="text-[var(--ink)] hover:text-[var(--wax)]">
                      {o.profiles?.email ?? '—'}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    {o.document_name}
                    {o.completed && (
                      <span className="ml-2 rounded-full bg-[var(--complete)]/15 px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--complete)]">
                        Completed
                      </span>
                    )}
                    {o.is_expedited && (
                      <span className="ml-2 rounded-full bg-[var(--brass)]/20 px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--brass)]">
                        Expedited
                      </span>
                    )}
                    {o.mail_in && (
                      <span className="ml-2 rounded-full bg-[var(--line)] px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--slate)]">
                        Mail-in
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">{SERVICE_LABEL[o.service]}</td>
                  <td className="px-4 py-3 text-xs">{o.destination_country || '—'}</td>
                  <td className="px-4 py-3">
                    <span className={o.payment_status === 'paid' ? 'text-[var(--brass)]' : 'text-[var(--wax)]'}>
                      {o.payment_status === 'paid' ? 'Paid' : 'Unpaid'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={o.status} />
                  </td>
                  <td className="px-4 py-3">
                    {isAdmin ? (
                      <select
                        value={o.assigned_to || ''}
                        onChange={(e) => assignOrder(o.id, e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                        className="rounded-lg border border-[var(--line)] bg-white/70 px-2 py-1.5 text-xs outline-none focus:border-[var(--wax)]"
                      >
                        <option value="">Unassigned</option>
                        {staffList.map((s) => (
                          <option key={s.id} value={s.id}>{s.full_name || s.email}</option>
                        ))}
                      </select>
                    ) : (
                      <span className="font-mono text-xs text-[var(--slate)]">
                        {o.assignee?.full_name || o.assignee?.email || 'Unassigned'}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[var(--slate)]">
                    {o.needed_by_date ? new Date(o.needed_by_date).toLocaleDateString() : '—'}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[var(--slate)]">
                    {new Date(o.created_at).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>}
    </StaffShell>
  )
}

function StatusBadge({ status }) {
  const colors = {
    received: 'bg-[var(--line)] text-[var(--ink)]',
    in_process: 'bg-[var(--brass)]/25 text-[var(--brass)]',
    ready: 'bg-[var(--wax)]/15 text-[var(--wax)]',
    shipped: 'bg-[var(--navy)]/10 text-[var(--ink)]',
  }
  return (
    <span className={`rounded-full px-3 py-1 font-mono text-xs uppercase tracking-wide ${colors[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  )
}
