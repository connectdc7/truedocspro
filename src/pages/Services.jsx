import { Link } from 'react-router-dom'
import Layout from '../components/Layout'
import CountryFinder from '../components/CountryFinder'
import useDocumentHead from '../lib/useDocumentHead'
import { NotaryFrontVisual, ApostilleFrontVisual, EmbassyFrontVisual, CourierFrontVisual, OnlineNotaryFrontVisual } from '../components/ServiceFrontVisuals'

const DETAIL = [
  {
    id: 'apostille',
    name: 'Apostille',
    price: '$175 first document, $75 each additional',
    expedited: 'Expedited (1–2 business days): +$40',
    desc: 'An apostille is a single certificate recognized by every Hague Apostille Convention member country — no embassy visit required. We handle the state-level authentication for you.',
    good: ['Birth, marriage, and death certificates', 'Diplomas and transcripts', 'Corporate documents', 'FBI background checks'],
  },
  {
    id: 'embassy',
    name: 'Embassy legalization',
    price: 'From $250 / document',
    expedited: 'Expedited (2–4 weeks): +$75',
    desc: 'For countries outside the Hague Convention, documents need a full chain of authentication: county or state, then the U.S. Department of State, then the destination country\u2019s embassy or consulate.',
    good: ['Documents bound for non-Hague countries', 'Commercial invoices and certificates of origin', 'Adoption paperwork', 'Multi-country document chains'],
  },
]

const CARDS = [
  {
    id: 'online-notary',
    name: 'Online notary',
    chip: '$30 per notarization',
    price: '$30 / notarization',
    sub: 'Remote notarization over live video · Maryland-commissioned notary · Pay online, pick a time',
    visual: <OnlineNotaryFrontVisual />,
    to: '/online-notary',
    cta: 'Book an online notary',
    body: (
      <>
        <p>
          Notarize your digital document from anywhere. Choose a time, pay securely online, and meet our notary on a
          live video session to verify your ID and sign. Acceptance of remote notarizations depends on the document and
          who receives it, so check with them first.
        </p>
        <p>
          <strong className="text-[var(--ink)]">Already notarized?</strong> Upload your notarized document, or request to mail
          in the paper original, and start your apostille or embassy legalization directly.
        </p>
        <p>
          <strong className="text-[var(--ink)]">Digitally signed and not notarized?</strong> Skip the video session. Upload it with your
          order and we notarize it as a true copy for $15 per document, so legalization can begin.
        </p>
      </>
    ),
  },
  ...DETAIL.map((d) => ({
    id: d.id,
    name: d.name,
    chip: d.id === 'apostille' ? 'From $175' : 'From $250',
    price: d.price,
    sub: d.expedited,
    visual: d.id === 'apostille' ? <ApostilleFrontVisual /> : <EmbassyFrontVisual />,
    to: '/portal/new',
    cta: `Submit for ${d.name.toLowerCase()}`,
    body: <p>{d.desc}</p>,
    good: d.good,
  })),
  {
    id: 'courier',
    name: 'Local courier',
    chip: 'Instant quote',
    price: 'Instant quote by distance',
    sub: 'DC, Maryland & Virginia · Rush option available',
    visual: <CourierFrontVisual />,
    to: '/courier-service',
    cta: 'Get a courier quote',
    body: (
      <p>
        Need something picked up and delivered locally — with or without a notary service? Enter the
        pickup and drop-off addresses, see your price immediately, pay online, and track the handoff step by step.
        Every pickup and delivery is logged with a timestamp and proof.
      </p>
    ),
    good: ['Contracts and signed documents', 'Documents to and from SOS offices', 'Embassy and consulate drop-offs', 'Small packages and sealed envelopes'],
  },
]

export default function Services() {
  useDocumentHead({
    title: 'Services & Pricing — Apostille, Notary, Courier',
    description:
      'Online notary $30, apostille from $175, embassy legalization from $250, plus local courier across DC, Maryland and Virginia. See pricing and turnaround times.',
    path: '/services',
  })
  return (
    <Layout>
      <section className="border-b border-[var(--line)] px-6 py-16 text-center">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-[var(--wax)]">Services &amp; pricing</p>
        <h1 className="font-display mx-auto mt-3 max-w-3xl text-4xl font-semibold text-[var(--ink)]">
          Notarize online, authenticate for use abroad, and have it delivered — one place to track it all.
        </h1>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-14">
        <div className="grid gap-6 md:grid-cols-2">
          {CARDS.map((c) => (
            <article key={c.id} id={c.id} className="flex scroll-mt-24 flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-white shadow-sm">
              <div className="relative flex h-40 items-center justify-center bg-gradient-to-br from-[#0B2E6B] via-[#123F8C] to-[#1B4FA6]">
                <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full border border-white/10" />
                <div aria-hidden="true" className="pointer-events-none absolute -left-8 -bottom-12 h-36 w-36 rounded-full border border-white/10" />
                <span className="absolute left-4 top-4 rounded-full bg-[var(--gold)] px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wide text-[var(--navy)]">{c.chip}</span>
                <div className="h-[104px] w-[104px] rounded-2xl bg-white/95 p-1.5 shadow-lg">{c.visual}</div>
              </div>
              <div className="flex flex-1 flex-col p-6 md:p-7">
                <h2 className="font-display text-2xl font-semibold text-[var(--ink)]">{c.name}</h2>
                <p className="mt-1.5 font-mono text-sm text-[var(--brass)]">{c.price}</p>
                <p className="mt-1 font-mono text-xs text-[var(--slate)]">{c.sub}</p>
                <div className="mt-4 space-y-3 text-[15px] leading-relaxed text-[var(--slate)]">{c.body}</div>
                {c.good && (
                  <>
                    <p className="mt-5 font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Common documents</p>
                    <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {c.good.map((g) => (
                        <li key={g} className="flex items-start gap-2 text-sm text-[var(--ink)]/85">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--wax)]" />
                          {g}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <div className="mt-auto pt-6">
                  <Link to={c.to} className="inline-block rounded-full bg-[var(--navy)] px-6 py-3 text-sm font-medium text-[var(--parchment)] transition-colors hover:bg-[var(--wax)]">
                    {c.cta}
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="border-t border-[var(--line)] bg-[var(--parchment-dim)] px-6 py-14 text-center">
        <h2 className="font-display text-2xl font-semibold text-[var(--ink)]">Not sure which service you need?</h2>
        <p className="mx-auto mt-2 mb-7 max-w-md text-sm text-[var(--slate)]">Tell us the destination country and we’ll show the exact route and price.</p>
        <CountryFinder compact />
        <p className="mt-6 text-sm"><Link to="/guide" className="text-[var(--wax)] underline">Use the full document guide</Link></p>
      </section>
    </Layout>
  )
}
