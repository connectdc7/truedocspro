import { Link } from 'react-router-dom'
import Layout from '../components/Layout'
import CountryFinder from '../components/CountryFinder'
import useDocumentHead from '../lib/useDocumentHead'

const DETAIL = [
  {
    id: 'apostille',
    name: 'Apostille',
    price: 'From $85 / document',
    expedited: 'Expedited (1–2 business days): +$40',
    desc: 'An apostille is a single certificate recognized by every Hague Apostille Convention member country — no embassy visit required. We handle the state-level authentication for you.',
    good: ['Birth, marriage, and death certificates', 'Diplomas and transcripts', 'Corporate documents', 'FBI background checks'],
  },
  {
    id: 'embassy',
    name: 'Embassy legalization',
    price: 'From $150 / document',
    expedited: 'Expedited (2–4 weeks): +$75',
    desc: 'For countries outside the Hague Convention, documents need a full chain of authentication: county or state, then the U.S. Department of State, then the destination country\u2019s embassy or consulate.',
    good: ['Documents bound for non-Hague countries', 'Commercial invoices and certificates of origin', 'Adoption paperwork', 'Multi-country document chains'],
  },
]

export default function Services() {
  useDocumentHead({
    title: 'Services & Pricing — Online Notary, Apostille, Embassy Legalization, Courier',
    description:
      'Online notary $30, apostille from $85, embassy legalization from $150, plus local courier across DC, Maryland and Virginia. See pricing and turnaround times.',
    path: '/services',
  })
  return (
    <Layout>
      <section className="border-b border-[var(--line)] px-6 py-16 text-center">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-[var(--wax)]">Services &amp; pricing</p>
        <h1 className="font-display mt-3 text-4xl font-semibold text-[var(--ink)]">
          Notarize online, authenticate for use abroad, and have it delivered — one place to track it all.
        </h1>
      </section>

      <section className="mx-auto max-w-5xl px-6 py-16 space-y-16">
        <div id="online-notary" className="grid gap-8 border-b border-[var(--line)] pb-16 md:grid-cols-[1fr_1.4fr]">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[var(--ink)]">Online notary</h2>
            <p className="mt-2 font-mono text-sm text-[var(--brass)]">$30 / notarization</p>
            <p className="mt-1 font-mono text-xs text-[var(--slate)]">Remote notarization over live video · Maryland-commissioned notary · Pay online, pick a time</p>
            <Link
              to="/online-notary"
              className="mt-6 inline-block rounded-full border border-[var(--ink)]/25 px-5 py-2.5 text-sm font-medium text-[var(--ink)] hover:border-[var(--wax)] hover:text-[var(--wax)] transition-colors"
            >
              Book an online notary
            </Link>
          </div>
          <div>
            <p className="text-[15px] leading-relaxed text-[var(--slate)]">
              Notarize your digital document from anywhere. Choose a time, pay securely online, and meet our notary on a
              live video session to verify your ID and sign. Acceptance of remote notarizations depends on the document and
              who receives it, so check with them first.
            </p>
            <p className="mt-4 text-[15px] leading-relaxed text-[var(--slate)]">
              <strong className="text-[var(--ink)]">Already notarized?</strong> Upload your notarized document, or request to mail
              in the paper original, and start your apostille or embassy legalization directly.
            </p>
            <p className="mt-4 text-[15px] leading-relaxed text-[var(--slate)]">
              <strong className="text-[var(--ink)]">Digitally signed and not notarized?</strong> Skip the video session. Upload it with your
              order and we notarize it as a true copy for $15 per document, so legalization can begin.
            </p>
          </div>
        </div>
        {DETAIL.map((s) => (
          <div key={s.id} id={s.id} className="grid gap-8 border-b border-[var(--line)] pb-16 last:border-0 md:grid-cols-[1fr_1.4fr]">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[var(--ink)]">{s.name}</h2>
              <p className="mt-2 font-mono text-sm text-[var(--brass)]">{s.price}</p>
              <p className="mt-1 font-mono text-xs text-[var(--slate)]">{s.expedited}</p>
              <Link
                to="/portal/new"
                className="mt-6 inline-block rounded-full border border-[var(--ink)]/25 px-5 py-2.5 text-sm font-medium text-[var(--ink)] hover:border-[var(--wax)] hover:text-[var(--wax)] transition-colors"
              >
                Submit for {s.name.toLowerCase()}
              </Link>
            </div>
            <div>
              <p className="text-[15px] leading-relaxed text-[var(--slate)]">{s.desc}</p>
              <p className="mt-5 font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Common documents</p>
              <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {s.good.map((g) => (
                  <li key={g} className="flex items-start gap-2 text-sm text-[var(--ink)]/85">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--wax)]" />
                    {g}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ))}
        <div id="courier" className="grid gap-8 pt-2 md:grid-cols-[1fr_1.4fr]">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[var(--ink)]">Local courier</h2>
            <p className="mt-2 font-mono text-sm text-[var(--brass)]">Instant quote by distance</p>
            <p className="mt-1 font-mono text-xs text-[var(--slate)]">DC, Maryland &amp; Virginia · Rush option available</p>
            <Link
              to="/courier-service"
              className="mt-6 inline-block rounded-full border border-[var(--ink)]/25 px-5 py-2.5 text-sm font-medium text-[var(--ink)] hover:border-[var(--wax)] hover:text-[var(--wax)] transition-colors"
            >
              Get a courier quote
            </Link>
          </div>
          <div>
            <p className="text-[15px] leading-relaxed text-[var(--slate)]">
              Need something picked up and delivered locally — with or without a notary service? Enter the
              pickup and drop-off addresses, see your price immediately, pay online, and track the handoff step by step.
              Every pickup and delivery is logged with a timestamp and proof.
            </p>
            <ul className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {['Contracts and signed documents', 'Documents to and from SOS offices', 'Embassy and consulate drop-offs', 'Small packages and sealed envelopes'].map((g) => (
                <li key={g} className="flex items-start gap-2 text-sm text-[var(--ink)]/85">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--wax)]" />
                  {g}
                </li>
              ))}
            </ul>
          </div>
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
