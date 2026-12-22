import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Layout from '../components/Layout'
import HelpStrip from '../components/HelpStrip'
import CountrySelect from '../components/CountrySelect'
import { useAuth } from '../lib/AuthContext'
import { supabase, DOCUMENTS_BUCKET } from '../lib/supabaseClient'
import { HAGUE_COUNTRIES, US_STATES } from '../lib/countries'
import LegalizationPath from '../components/LegalizationPath'
import { NOTARY_COPY, baseFee, docFee } from '../lib/pricing'
import { checkUpload, imageQualityWarning } from '../lib/uploadCheck'
import Turnstile from '../components/Turnstile'
import { Link, useLocation } from 'react-router-dom'

const SERVICES = [
  { value: 'apostille', label: 'Apostille', price: 175, extra: 75, expedite: 40, standardTurnaround: '3–7 business days', expeditedTurnaround: '1–2 business days' },
  { value: 'embassy', label: 'Embassy legalization', price: 250, expedite: 75, standardTurnaround: '4–6 weeks', expeditedTurnaround: '2–4 weeks' },
]


export default function NewOrder() {
  const { user } = useAuth()
  const location = useLocation()
  const [params] = useSearchParams()
  const ronToken = params.get('ron')
  // Set when the client arrives from an online-notary handoff: the notarized document is already with us
  const [ronInfo, setRonInfo] = useState(null) // { hasFile }
  const [ronError, setRonError] = useState('')
  const [contactName, setContactName] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [destinationCountry, setDestinationCountry] = useState('')
  const [neededByDate, setNeededByDate] = useState('')
  const [service, setService] = useState('apostille')
  const [expedited, setExpedited] = useState(false)
  const [notaryCopy, setNotaryCopy] = useState(false)
  const [quantity, setQuantity] = useState(1)
  const [documents, setDocuments] = useState([{ name: '', file: null, mailIn: false, documentType: 'personal' }])
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [accEmail, setAccEmail] = useState('')
  const [accPassword, setAccPassword] = useState('')
  const [captchaToken, setCaptchaToken] = useState('')
  const [needsConfirm, setNeedsConfirm] = useState(false)
  const [photoWarn, setPhotoWarn] = useState({})
  const [restored, setRestored] = useState(false)
  const [promoInput, setPromoInput] = useState('')
  const [promo, setPromo] = useState(null)
  const [promoMsg, setPromoMsg] = useState('')
  const [promoBusy, setPromoBusy] = useState(false)
  const [heardFrom, setHeardFrom] = useState('')
  const [heardOther, setHeardOther] = useState('')

  // Restore a draft saved before the client had to confirm their email or log in (files can't be saved)
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem('tdp_order_draft')
      if (raw) {
        const d = JSON.parse(raw)
        setContactName(d.contactName || ''); setCompanyName(d.companyName || ''); setContactPhone(d.contactPhone || '')
        setDestinationCountry(d.destinationCountry || ''); setNeededByDate(d.neededByDate || ''); setService(d.service || 'apostille')
        setExpedited(Boolean(d.expedited)); setNotaryCopy(Boolean(d.notaryCopy)); setNotes(d.notes || ''); setOriginState(d.originState || '')
        if (Array.isArray(d.documents) && d.documents.length) {
          setQuantity(d.documents.length)
          setDocuments(d.documents.map((x) => ({ name: x.name || '', file: null, mailIn: Boolean(x.mailIn), documentType: x.documentType || 'personal' })))
        }
        setAccEmail(d.accEmail || '')
        setPromoInput(d.promoInput || '')
        setHeardFrom(d.heardFrom || ''); setHeardOther(d.heardOther || '')
        setRestored(true)
      }
    } catch { /* ignore a bad draft */ }
  }, [])

  const saveDraft = () => {
    try {
      sessionStorage.setItem('tdp_order_draft', JSON.stringify({
        contactName, companyName, contactPhone, destinationCountry, neededByDate, service, expedited, notaryCopy, notes, originState, accEmail, heardFrom, heardOther, promoInput: promo ? promo.code : promoInput,
        documents: documents.map((d) => ({ name: d.name, mailIn: d.mailIn, documentType: d.documentType })),
      }))
    } catch { /* storage unavailable */ }
  }

  const pickFile = async (i, file) => {
    updateDoc(i, { file })
    setPhotoWarn((w) => ({ ...w, [i]: null }))
    if (file) {
      const warn = await imageQualityWarning(file)
      setPhotoWarn((w) => ({ ...w, [i]: warn }))
    }
  }

  const isHagueCountry = HAGUE_COUNTRIES.includes(destinationCountry)

  useEffect(() => {
    if (!ronToken) return
    let active = true
    async function loadHandoff() {
      const { data, error: e } = await supabase.functions.invoke('ron-legalize', { body: { action: 'info', token: ronToken } })
      if (!active) return
      if (e || data?.error) return setRonError('We could not load your notarized document details. You can still fill in the form below.')
      setContactName(data.contact_name || '')
      setContactPhone(data.contact_phone || '')
      if (data.country) setDestinationCountry(data.country)
      let file = null
      if (data.file_url) {
        try {
          const blob = await (await fetch(data.file_url)).blob()
          file = new File([blob], data.file_name || 'notarized-document.pdf', { type: blob.type || 'application/pdf' })
        } catch { /* fall back to no file */ }
      }
      if (!active) return
      setDocuments([{ name: data.document_name || 'Notarized document', file, mailIn: false, documentType: 'personal' }])
      setRonInfo({ hasFile: Boolean(file) })
    }
    loadHandoff()
    return () => { active = false }
  }, [ronToken])
  const [embassyFees, setEmbassyFees] = useState({ personal: null, business: null })
  const [originState, setOriginState] = useState('')
  const [sosFeeCents, setSosFeeCents] = useState(0)

  useEffect(() => {
    if (!originState) {
      setSosFeeCents(0)
      return
    }
    supabase
      .from('sos_fees')
      .select('fee_cents')
      .eq('state', originState)
      .maybeSingle()
      .then(({ data }) => setSosFeeCents(data?.fee_cents || 0))
  }, [originState])

  useEffect(() => {
    if (!destinationCountry) return
    setService(isHagueCountry ? 'apostille' : 'embassy')
  }, [destinationCountry, isHagueCountry])

  useEffect(() => {
    if (!destinationCountry || isHagueCountry) {
      setEmbassyFees({ personal: null, business: null })
      return
    }
    supabase
      .from('embassy_fees')
      .select('document_type, fee_cents')
      .eq('country', destinationCountry)
      .then(({ data }) => {
        const next = { personal: null, business: null }
        ;(data ?? []).forEach((f) => {
          if (f.fee_cents > 0) next[f.document_type] = f.fee_cents
        })
        setEmbassyFees(next)
      })
  }, [destinationCountry, isHagueCountry])

  const selected = SERVICES.find((s) => s.value === service)
  const baseTotal = useMemo(
    () => baseFee(selected, quantity) + ((expedited ? selected.expedite : 0) + (notaryCopy ? NOTARY_COPY.price : 0)) * quantity,
    [selected, expedited, notaryCopy, quantity]
  )
  const embassyFeeTotal = useMemo(() => {
    if (isHagueCountry) return 0
    return documents.reduce((sum, doc) => {
      const feeCents = embassyFees[doc.documentType]
      return sum + (feeCents ? feeCents / 100 : 0)
    }, 0)
  }, [documents, embassyFees, isHagueCountry])
  const sosFeeTotal = useMemo(() => {
    if (!originState || !sosFeeCents) return 0
    return (sosFeeCents / 100) * quantity
  }, [originState, sosFeeCents, quantity])
  // Promo discount applies to our service fee only (never government, Secretary of State or embassy fees)
  const discountTotal = useMemo(() => {
    if (!promo) return 0
    // Each document's own service fee (the first costs more than the extras) is discounted separately, like the checkout does
    let sum = 0
    for (let i = 0; i < quantity; i++) {
      const perDoc = docFee(selected, i) + (expedited ? selected.expedite : 0) + (notaryCopy ? NOTARY_COPY.price : 0)
      sum += promo.percent_off ? Math.floor(perDoc * 100 * promo.percent_off / 100) / 100 : Math.min((promo.amount_off_cents || 0) / 100, perDoc)
    }
    return sum
  }, [promo, selected, expedited, notaryCopy, quantity])
  const total = Math.max(0, baseTotal + embassyFeeTotal + sosFeeTotal - discountTotal)

  async function applyPromo() {
    const code = promoInput.trim()
    if (!code) return
    setPromoBusy(true); setPromoMsg('')
    try {
      const { data } = await supabase.functions.invoke('promo-check', { body: { code, scope: 'document' } })
      if (data?.valid) { setPromo({ code: data.code, percent_off: data.percent_off, amount_off_cents: data.amount_off_cents }); setPromoInput(data.code) }
      else { setPromo(null); setPromoMsg(data?.error || 'That promo code is not valid.') }
    } catch { setPromo(null); setPromoMsg('We could not check that code. Please try again.') }
    setPromoBusy(false)
  }

  const setQty = (n) => {
    const clamped = Math.max(1, Math.min(10, n))
    setQuantity(clamped)
    setDocuments((prev) => {
      const next = [...prev]
      while (next.length < clamped) next.push({ name: '', file: null, mailIn: false, documentType: 'personal' })
      return next.slice(0, clamped)
    })
  }

  const updateDoc = (index, patch) => {
    setDocuments((prev) => prev.map((d, i) => (i === index ? { ...d, ...patch } : d)))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!ronInfo && documents.some((d) => !d.mailIn && !d.file)) {
      setError('Please attach a file for each document, or check "I\'ll mail this in" instead.')
      return
    }
    if (documents.some((d) => d.mailIn && !d.name.trim())) {
      setError('Please name each document you plan to mail in.')
      return
    }
    setSubmitting(true)
    setError('')

    try {
      let uid = user?.id
      if (!uid) {
        const { data: su, error: suErr } = await supabase.auth.signUp({
          email: accEmail,
          password: accPassword,
          options: { data: { full_name: contactName }, captchaToken: captchaToken || undefined },
        })
        if (suErr) throw suErr
        supabase.functions.invoke('notify-signup-welcome', { body: { email: accEmail, full_name: contactName } })
        if (!su.session) {
          // Email confirmation is required (or the address already has an account): keep the details and ask them to continue after confirming
          saveDraft()
          setNeedsConfirm(true)
          return
        }
        uid = su.session.user.id
      }
      const orderIds = []
      for (const doc of documents) {
        let path = null
        if (!doc.mailIn && doc.file) {
          const bad = await checkUpload(doc.file)
          if (bad) throw new Error(`${doc.name || 'Document'}: ${bad}`)
          const ext = doc.file.name.split('.').pop().toLowerCase()
          path = `${uid}/${crypto.randomUUID()}.${ext}`

          const { error: uploadError } = await supabase.storage
            .from(DOCUMENTS_BUCKET)
            .upload(path, doc.file, { upsert: false })
          if (uploadError) throw uploadError
        }

        const embassyFeeForDoc = !isHagueCountry && embassyFees[doc.documentType] ? embassyFees[doc.documentType] : 0

        const { data: newOrder, error: insertError } = await supabase
          .from('orders')
          .insert({
            user_id: uid,
            service,
            is_expedited: expedited,
            notary_copy: notaryCopy && !ronInfo && !doc.mailIn,
            document_name: doc.name || doc.file?.name,
            document_type: doc.documentType,
            embassy_fee_cents: embassyFeeForDoc,
            notes: ronInfo && !path ? [notes, 'Notarized online through True Doc Pros — no upload from client; use the online notary session record.'].filter(Boolean).join('\n') : notes,
            file_path: path,
            mail_in: doc.mailIn,
            status: 'received',
            contact_name: contactName,
            company_name: companyName || null,
            contact_phone: contactPhone,
            destination_country: destinationCountry,
            needed_by_date: neededByDate || null,
            origin_state: originState || null,
            sos_fee_cents: sosFeeCents,
            promo_code: promo ? promo.code : null,
            heard_from: heardFrom ? (heardFrom === 'Other' && heardOther.trim() ? `Other: ${heardOther.trim()}` : heardFrom).slice(0, 120) : null,
          })
          .select()
          .single()
        if (insertError) throw insertError
        orderIds.push(newOrder.id)
      }

      // Mail-in requests: email the client (and us) about the mailing address
      if (documents.some((d) => d.mailIn)) {
        supabase.functions.invoke('mail-in-request', { body: { order_ids: orderIds } }).catch(() => {})
      }

      // Kick off payment — ask our Edge Function for a Stripe Checkout link
      // covering all documents submitted in this batch
      const { data: sessionData, error: sessionError } = await supabase.functions.invoke(
        'create-checkout-session',
        { body: { order_ids: orderIds } }
      )
      if (sessionError) {
        let msg = ''
        try { msg = (await sessionError.context?.json())?.error } catch { /* ignore */ }
        throw new Error(msg || sessionError.message)
      }
      if (!sessionData?.url) throw new Error('Could not start checkout — please try again.')

      try { sessionStorage.removeItem('tdp_order_draft') } catch { /* ignore */ }
      window.location.href = sessionData.url
      return
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  if (needsConfirm) {
    return (
      <Layout>
        <section className="mx-auto max-w-md px-6 py-24 text-center">
          <h1 className="font-display text-2xl font-semibold text-[var(--ink)]">Check your email</h1>
          <p className="mt-3 text-sm text-[var(--slate)]">
            We sent a confirmation link to {accEmail}. Confirm it, then log in and your order details will be waiting. You’ll only need to attach your file again.
          </p>
          <p className="mt-3 text-sm text-[var(--slate)]">Already have an account with this email? Log in instead.</p>
          <Link to="/login" state={{ from: { pathname: '/portal/new' } }} className="mt-6 inline-block rounded-full bg-[var(--navy)] px-6 py-3 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax)]">Go to log in</Link>
        </section>
      </Layout>
    )
  }

  return (
    <Layout>
      <section className="mx-auto max-w-xl px-6 py-16">
        <h1 className="font-display text-3xl font-semibold text-[var(--ink)]">Submit a document</h1>
        <div className="sticky top-[84px] z-30 -mx-2 mt-3 flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--parchment)]/95 px-4 py-2.5 shadow-sm backdrop-blur">
          <span className="text-xs text-[var(--slate)]">{selected.label}{expedited ? ' · expedited' : ''}{quantity > 1 ? ` · ${quantity} documents` : ''}</span>
          <span className="font-display text-base font-semibold text-[var(--ink)]">${total.toFixed(2)} <span className="font-sans text-[11px] font-normal text-[var(--slate)]">so far</span></span>
        </div>
        {restored && <p className="mt-3 rounded-lg bg-[var(--brass)]/10 p-3 text-xs text-[var(--ink)]">Welcome back. We saved your details. Please attach your file(s) again.</p>}
        <p className="mt-2 text-sm text-[var(--slate)]">
          Files are uploaded to your private, secure storage — only you and our team can access them.
        </p>

        {!ronToken && (
          <div className="mt-6 rounded-xl border border-[var(--line)] bg-[var(--parchment-dim)] p-4 text-sm text-[var(--ink)]">
            <p className="font-medium">Apostille and legalization start with a notarized document.</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-[var(--slate)]">
              <li><strong className="text-[var(--ink)]">Already notarized?</strong> Upload it below, or choose to mail in the paper original and we’ll email you our address.</li>
              <li><strong className="text-[var(--ink)]">Not notarized yet?</strong> <a href="/online-notary" className="text-[var(--wax)] underline">Book an online notary</a> first. We’ll send you straight back here afterwards.</li>
            </ul>
          </div>
        )}
        {ronError && <p className="mt-4 rounded-lg bg-[var(--wax)]/10 p-3 text-sm text-[var(--ink)]">{ronError}</p>}
        {ronInfo && <p className="mt-4 rounded-lg bg-[var(--brass)]/10 p-3 text-sm text-[var(--ink)]">Your document was notarized online. Review the details below and pay to start your {isHagueCountry ? 'apostille' : 'embassy legalization'}. You don’t need to upload anything.</p>}
        <form onSubmit={handleSubmit} className="mt-8 space-y-6">
          <div className="rounded-xl border border-[var(--line)] bg-[var(--parchment-dim)] p-5">
            <p className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Your details</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]" htmlFor="contactName">
                  Contact name
                </label>
                <input
                  id="contactName"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  className="mt-2 w-full rounded-lg border border-[var(--line)] bg-white/70 px-4 py-3 text-sm outline-none focus:border-[var(--wax)]"
                />
              </div>
              <div>
                <label className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]" htmlFor="companyName">
                  Company name <span className="normal-case text-[var(--slate)]">(if applicable)</span>
                </label>
                <input
                  id="companyName"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="mt-2 w-full rounded-lg border border-[var(--line)] bg-white/70 px-4 py-3 text-sm outline-none focus:border-[var(--wax)]"
                />
              </div>
              <div>
                <label className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]" htmlFor="contactPhone">
                  Contact number
                </label>
                <input
                  id="contactPhone"
                  type="tel"
                  required
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="mt-2 w-full rounded-lg border border-[var(--line)] bg-white/70 px-4 py-3 text-sm outline-none focus:border-[var(--wax)]"
                />
              </div>
              <div>
                <label className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]" htmlFor="destinationCountry">
                  Country of use
                </label>
                <CountrySelect
                  id="destinationCountry"
                  value={destinationCountry}
                  onChange={setDestinationCountry}
                />
                {destinationCountry && isHagueCountry && (
                  <p className="mt-2 rounded-lg bg-[var(--brass)]/10 px-3 py-2 text-xs text-[var(--brass)]">
                    This is a Hague Convention country — you'll need an apostille, not embassy legalization.
                    Secretary of State fees vary by state and will be added to your order after we determine
                    the exact amount.
                  </p>
                )}
                {destinationCountry && !isHagueCountry && (embassyFees.personal || embassyFees.business) && (
                  <p className="mt-2 rounded-lg bg-[var(--wax)]/10 px-3 py-2 text-xs text-[var(--wax)]">
                    Embassy legalization fee for {destinationCountry}:{' '}
                    {embassyFees.personal && `Personal $${(embassyFees.personal / 100).toFixed(2)}`}
                    {embassyFees.personal && embassyFees.business && ' · '}
                    {embassyFees.business && `Business $${(embassyFees.business / 100).toFixed(2)}`}
                    {' '}— added to your total below based on each document's type.
                  </p>
                )}
                {destinationCountry && !isHagueCountry && !embassyFees.personal && !embassyFees.business && (
                  <p className="mt-2 rounded-lg bg-[var(--parchment-dim)] px-3 py-2 text-xs text-[var(--slate)]">
                    This is not a Hague Convention country — embassy legalization is required. We'll follow up
                    with the exact embassy fee for {destinationCountry} after you submit.
                  </p>
                )}
              </div>

              <div>
                <label className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]" htmlFor="originState">
                  State where document originates
                </label>
                <select
                  id="originState"
                  value={originState}
                  onChange={(e) => setOriginState(e.target.value)}
                  className="mt-2 w-full rounded-lg border border-[var(--line)] bg-white/70 px-4 py-3 text-sm outline-none focus:border-[var(--wax)]"
                >
                  <option value="">Select a state…</option>
                  {US_STATES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                {originState && (
                  <p className="mt-1.5 text-xs text-[var(--slate)]">
                    {sosFeeCents > 0
                      ? `Secretary of State fee: $${(sosFeeCents / 100).toFixed(2)} per document`
                      : `We'll confirm the exact Secretary of State fee for ${originState} after you submit.`}
                  </p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]" htmlFor="neededByDate">
                  Requested completion date
                </label>
                <input
                  id="neededByDate"
                  type="date"
                  required
                  value={neededByDate}
                  onChange={(e) => setNeededByDate(e.target.value)}
                  className="mt-2 w-full rounded-lg border border-[var(--line)] bg-white/70 px-4 py-3 text-sm outline-none focus:border-[var(--wax)]"
                />
              </div>
            </div>

            {destinationCountry && (
              <div className="mt-4">
                <LegalizationPath isHague={isHagueCountry} country={destinationCountry} />
              </div>
            )}
          </div>

          <div>
            <label className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Service</label>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {SERVICES.map((s) => (
                <button
                  type="button"
                  key={s.value}
                  onClick={() => setService(s.value)}
                  className={`rounded-lg border px-3 py-2.5 text-sm transition-colors ${
                    service === s.value
                      ? 'border-[var(--wax)] bg-[var(--wax)]/10 text-[var(--wax)]'
                      : 'border-[var(--line)] text-[var(--ink)] hover:border-[var(--wax)]'
                  }`}
                >
                  {s.label}
                  <span className="block font-mono text-xs">${s.price}{s.extra ? ` + $${s.extra} each extra` : ''}</span>
                </button>
              ))}
            </div>
          </div>

          <div
            className={`rounded-xl border p-4 transition-colors ${
              expedited ? 'border-[var(--brass)] bg-[var(--brass)]/10' : 'border-[var(--line)]'
            }`}
          >
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={expedited}
                onChange={(e) => setExpedited(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[var(--brass)]"
              />
              <span>
                <span className="block text-sm font-medium text-[var(--ink)]">
                  Expedited processing — +${selected.expedite}
                </span>
                <span className="mt-1 block text-xs text-[var(--slate)]">
                  {expedited ? selected.expeditedTurnaround : selected.standardTurnaround} turnaround
                  {expedited ? '' : ` — or ${selected.expeditedTurnaround} if expedited`}
                </span>
              </span>
            </label>
          </div>

          <div>
            <label className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Number of documents</label>
            <div className="mt-2 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setQty(quantity - 1)}
                className="h-9 w-9 rounded-full border border-[var(--line)] text-[var(--ink)] hover:border-[var(--wax)]"
              >
                −
              </button>
              <span className="font-display w-8 text-center text-lg text-[var(--ink)]">{quantity}</span>
              <button
                type="button"
                onClick={() => setQty(quantity + 1)}
                className="h-9 w-9 rounded-full border border-[var(--line)] text-[var(--ink)] hover:border-[var(--wax)]"
              >
                +
              </button>
              <span className="text-xs text-[var(--slate)]">
                {quantity === 1 ? 'One document' : `${quantity} documents, same service`}
              </span>
            </div>
          </div>

          <div className="space-y-4">
            {documents.map((doc, i) => (
              <div key={i} className="rounded-xl border border-[var(--line)] p-4">
                <p className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">
                  Document {i + 1} of {quantity}
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">
                      Document name
                    </label>
                    <input
                      placeholder="e.g. Birth certificate"
                      value={doc.name}
                      onChange={(e) => updateDoc(i, { name: e.target.value })}
                      className="mt-2 w-full rounded-lg border border-[var(--line)] bg-white/60 px-4 py-3 text-sm outline-none focus:border-[var(--wax)]"
                    />
                  </div>
                  {ronInfo && (
                    <div className="rounded-lg bg-[var(--brass)]/10 p-3 text-xs text-[var(--ink)]">
                      {ronInfo.hasFile ? 'Your notarized document is attached. Nothing to upload.' : 'Nothing to upload — your notarized document is already with us.'}
                    </div>
                  )}
                  {!ronInfo && !doc.mailIn && (
                    <div>
                      <label className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">
                        Upload file
                      </label>
                      <input
                        type="file"
                        aria-label={`Upload file for document ${i + 1}`}
                        accept=".pdf,.jpg,.jpeg,.png"
                        required={!doc.mailIn && !doc.file}
                        onChange={(e) => pickFile(i, e.target.files?.[0] ?? null)}
                        className="mt-2 w-full rounded-lg border border-[var(--line)] bg-white/60 px-3 py-2.5 text-xs outline-none file:mr-3 file:rounded-full file:border-0 file:bg-[var(--navy)] file:px-3 file:py-1.5 file:text-[var(--parchment)] file:text-xs"
                      />
                      <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-full border border-[var(--navy)] px-4 py-2 text-xs font-medium text-[var(--navy)] hover:bg-[var(--navy)] hover:text-[var(--parchment)] sm:hidden">
                        Take a photo
                        <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => pickFile(i, e.target.files?.[0] ?? null)} />
                      </label>
                      {doc.file && !photoWarn[i] && <p className="mt-1.5 text-xs text-[var(--slate)]">Attached: {doc.file.name}</p>}
                      {photoWarn[i] && <p className="mt-1.5 rounded-lg bg-[var(--wax)]/10 px-3 py-2 text-xs text-[var(--wax)]">{photoWarn[i]} You can still continue if it’s fine.</p>}
                    </div>
                  )}
                </div>

                {!isHagueCountry && destinationCountry && (
                  <div className="mt-3">
                    <label className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Document type</label>
                    <div className="mt-2 flex gap-2">
                      {['personal', 'business'].map((t) => (
                        <button
                          type="button"
                          key={t}
                          onClick={() => updateDoc(i, { documentType: t })}
                          className={`rounded-lg border px-3 py-2 text-xs capitalize transition-colors ${
                            doc.documentType === t
                              ? 'border-[var(--wax)] bg-[var(--wax)]/10 text-[var(--wax)]'
                              : 'border-[var(--line)] text-[var(--ink)] hover:border-[var(--wax)]'
                          }`}
                        >
                          {t}
                          {embassyFees[t] ? ` — $${(embassyFees[t] / 100).toFixed(2)}` : ''}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {!ronInfo && <label className="mt-3 flex cursor-pointer items-start gap-2">
                  <input
                    type="checkbox"
                    checked={doc.mailIn}
                    onChange={(e) => updateDoc(i, { mailIn: e.target.checked, file: e.target.checked ? null : doc.file })}
                    className="mt-0.5 h-4 w-4 accent-[var(--brass)]"
                  />
                  <span className="text-xs text-[var(--ink)]">
                    My document is already notarized — I’ll mail in the paper original instead of uploading it
                  </span>
                </label>}

                {doc.mailIn && (
                  <div className="mt-3 rounded-lg border border-[var(--brass)]/40 bg-[var(--brass)]/10 p-4">
                    <p className="font-mono text-xs uppercase tracking-widest text-[var(--brass)]">Mailing in your notarized document</p>
                    <p className="mt-2 text-sm text-[var(--ink)]">
                      After you submit this request, we’ll email you the address to mail your document to, with instructions.
                    </p>
                    <p className="mt-2 text-xs text-[var(--slate)]">
                      Please don’t mail anything until you have our email. We’ll start processing once your document arrives.
                    </p>
                  </div>
                )}
              </div>
            ))}
            <p className="text-xs text-[var(--slate)]">PDF, JPG, or PNG for each document.</p>
          </div>

          <div>
            <label className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]" htmlFor="notes">
              Notes for our team (optional)
            </label>
            <textarea
              id="notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Destination country, deadline, special instructions"
              className="mt-2 w-full rounded-lg border border-[var(--line)] bg-white/60 px-4 py-3 text-sm outline-none focus:border-[var(--wax)]"
            />
          </div>

          {!ronInfo && (
            <label className="flex items-start gap-3 rounded-lg border border-[var(--line)] bg-white/40 p-4 text-sm text-[var(--ink)]">
              <input type="checkbox" checked={notaryCopy} onChange={(e) => setNotaryCopy(e.target.checked)} className="mt-1" />
              <span>
                <strong>My document isn’t notarized yet — notarize it for me as a true copy (+${NOTARY_COPY.price} per document).</strong>
                <span className="mt-1 block text-xs text-[var(--slate)]">
                  For digitally signed documents you upload. A notary prepares a certified copy so legalization can begin, with no video session needed. Not every document can be certified as a copy; if yours can’t, we’ll tell you before doing any work and refund this fee.
                </span>
              </span>
            </label>
          )}

          {!user && (
            <div className="rounded-xl border border-[var(--line)] bg-[var(--parchment-dim)] p-5">
              <p className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Create your account to track this order</p>
              <p className="mt-1 text-xs text-[var(--slate)]">Almost done. Add an email and password so you can follow your order. Already have an account? <Link to="/login" state={{ from: location }} onClick={saveDraft} className="text-[var(--wax)] underline">Log in</Link></p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <input type="email" required aria-label="Email" placeholder="Email" value={accEmail} onChange={(e) => setAccEmail(e.target.value)} className="w-full rounded-lg border border-[var(--line)] bg-white/70 px-4 py-3 text-sm outline-none focus:border-[var(--wax)]" />
                <input type="password" required minLength={10} aria-label="Password" placeholder="Password (10+ characters)" value={accPassword} onChange={(e) => setAccPassword(e.target.value)} className="w-full rounded-lg border border-[var(--line)] bg-white/70 px-4 py-3 text-sm outline-none focus:border-[var(--wax)]" />
              </div>
              <div className="mt-3"><Turnstile onVerify={setCaptchaToken} /></div>
            </div>
          )}

          {error && <p className="text-sm text-[var(--wax)]">{error}</p>}

          <div className="rounded-lg border border-[var(--line)] p-4">
            <label htmlFor="heard-from" className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">How did you hear about us? (optional)</label>
            <select id="heard-from" value={heardFrom} onChange={(e) => setHeardFrom(e.target.value)} className="mt-2 w-full rounded-lg border border-[var(--line)] bg-white/60 px-4 py-2.5 text-sm outline-none focus:border-[var(--wax)]">
              <option value="">Choose one</option>
              {['Google search', 'Google Maps or Business Profile', 'Friend or family', 'Social media', 'A business or notary referred me', 'I have used True Doc Pros before', 'Other'].map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
            {heardFrom === 'Other' && (
              <input value={heardOther} onChange={(e) => setHeardOther(e.target.value)} maxLength={80} placeholder="Tell us where" className="mt-2 w-full rounded-lg border border-[var(--line)] bg-white/60 px-4 py-2.5 text-sm outline-none focus:border-[var(--wax)]" />
            )}
          </div>

          <div className="rounded-lg border border-[var(--line)] p-4">
            <label htmlFor="promo-code" className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Promo code (optional)</label>
            {promo ? (
              <div className="mt-2 flex items-center justify-between rounded-lg bg-[var(--brass)]/10 px-3 py-2 text-sm text-[var(--ink)]">
                <span><strong>{promo.code}</strong> applied — {promo.percent_off ? `${promo.percent_off}% off` : `$${(promo.amount_off_cents / 100).toFixed(2)} off`} our service fee per document</span>
                <button type="button" onClick={() => { setPromo(null); setPromoInput(''); setPromoMsg('') }} className="text-xs text-[var(--wax)] underline">Remove</button>
              </div>
            ) : (
              <div className="mt-2 flex gap-2">
                <input id="promo-code" value={promoInput} onChange={(e) => setPromoInput(e.target.value.toUpperCase())} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyPromo() } }} placeholder="Enter code" autoCapitalize="characters" autoComplete="off" className="w-full rounded-lg border border-[var(--line)] bg-white/60 px-4 py-2.5 text-sm uppercase outline-none focus:border-[var(--wax)]" />
                <button type="button" onClick={applyPromo} disabled={promoBusy || !promoInput.trim()} className="whitespace-nowrap rounded-full border border-[var(--ink)]/25 px-5 py-2 text-sm font-medium text-[var(--ink)] hover:border-[var(--wax)] hover:text-[var(--wax)] disabled:opacity-50">{promoBusy ? 'Checking…' : 'Apply'}</button>
              </div>
            )}
            {promoMsg && <p className="mt-2 text-sm text-[var(--wax)]">{promoMsg}</p>}
            {promo && <p className="mt-2 text-xs text-[var(--slate)]">Government, Secretary of State and embassy fees are not discounted. The code is checked again when you pay.</p>}
          </div>

          <div className="rounded-lg border border-[var(--line)] p-4">
            <p className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">
              Preliminary invoice {quantity > 1 && `(${quantity} documents)`}
            </p>
            <div className="mt-3 space-y-1.5 text-sm">
              <div className="flex justify-between text-[var(--ink)]/85">
                <span>{selected.label} handling fee{quantity > 1 && selected.extra ? ' (first document)' : quantity > 1 ? ` × ${quantity}` : ''}</span>
                <span>${(quantity > 1 && selected.extra ? selected.price : selected.price * quantity).toFixed(2)}</span>
              </div>
              {quantity > 1 && selected.extra != null && (
                <div className="flex justify-between text-[var(--ink)]/85">
                  <span>{selected.label} handling fee, additional documents × {quantity - 1}</span>
                  <span>${(selected.extra * (quantity - 1)).toFixed(2)}</span>
                </div>
              )}
              {expedited && (
                <div className="flex justify-between text-[var(--ink)]/85">
                  <span>Expedited processing{quantity > 1 ? ` × ${quantity}` : ''}</span>
                  <span>${(selected.expedite * quantity).toFixed(2)}</span>
                </div>
              )}
              {notaryCopy && (
                <div className="flex justify-between text-[var(--ink)]/85">
                  <span>Notarized true copy{quantity > 1 ? ` × ${quantity}` : ''}</span>
                  <span>${(NOTARY_COPY.price * quantity).toFixed(2)}</span>
                </div>
              )}
              {sosFeeTotal > 0 && (
                <div className="flex justify-between text-[var(--ink)]/85">
                  <span>Secretary of State fee ({originState}){quantity > 1 ? ` × ${quantity}` : ''}</span>
                  <span>${sosFeeTotal.toFixed(2)}</span>
                </div>
              )}
              {discountTotal > 0 && (
                <div className="flex justify-between text-[var(--complete)]">
                  <span>Promo {promo.code}</span>
                  <span>−${discountTotal.toFixed(2)}</span>
                </div>
              )}
              {embassyFeeTotal > 0 && (
                <div className="flex justify-between text-[var(--ink)]/85">
                  <span>Embassy legalization fee ({destinationCountry})</span>
                  <span>${embassyFeeTotal.toFixed(2)}</span>
                </div>
              )}
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-[var(--line)] pt-3">
              <span className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Total due now</span>
              <span className="font-display text-lg font-semibold text-[var(--ink)]">${total.toFixed(2)}</span>
            </div>
            {!isHagueCountry && !embassyFeeTotal && destinationCountry && (
              <p className="mt-2 text-xs text-[var(--slate)]">
                Embassy fee for {destinationCountry} not yet set — we'll follow up with the exact amount.
              </p>
            )}
            {originState && !sosFeeTotal && (
              <p className="mt-2 text-xs text-[var(--slate)]">
                Secretary of State fee for {originState} not yet set — we'll follow up with the exact amount.
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-full bg-[var(--wax)] px-6 py-3.5 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)] transition-colors disabled:opacity-60"
          >
            {submitting ? 'Uploading…' : 'Continue to payment'}
          </button>
        </form>
      </section>
    <HelpStrip text="Not sure what to choose?" />
    </Layout>
  )
}
