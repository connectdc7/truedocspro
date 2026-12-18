import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import Layout from '../components/Layout'
import useDocumentHead from '../lib/useDocumentHead'
import useJsonLd from '../lib/jsonLd'
import { FAQ } from '../lib/faq'
import { SERVICE_PRICING, ONLINE_NOTARY, NOTARY_COPY, usd } from '../lib/pricing'

export default function Pricing() {
  useDocumentHead({
    title: 'Pricing & FAQ — Apostille, Legalization, Notary',
    description:
      'Transparent pricing: online notary $30, apostille $175 for the first document and $75 for each additional one, embassy legalization $250 per document, plus government fees at cost. Answers to common questions.',
    path: '/pricing',
  })
  const ld = useMemo(() => ({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  }), [])
  useJsonLd('faq', ld)

  return (
    <Layout>
      <section className="border-b border-[var(--line)] px-6 py-14 text-center">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-[var(--wax)]">Pricing</p>
        <h1 className="font-display mx-auto mt-3 max-w-2xl text-4xl font-semibold text-[var(--ink)]">Clear prices, no surprises.</h1>
        <p className="mx-auto mt-4 max-w-xl text-[var(--slate)]">
          Our service fee is fixed. Government fees and shipping are passed through at cost and shown before you pay.
        </p>
      </section>

      <section className="mx-auto max-w-5xl px-6 pt-12">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { k: 'Online notary', v: usd(ONLINE_NOTARY.price), n: 'per notarization' },
            { k: 'Apostille', v: usd(SERVICE_PRICING.apostille.price), n: `first document, ${usd(SERVICE_PRICING.apostille.extra)} each additional` },
            { k: 'Embassy legalization', v: usd(SERVICE_PRICING.embassy.price), n: 'per document' },
            { k: 'Local courier', v: 'Instant quote', n: 'priced by distance' },
          ].map((c) => (
            <div key={c.k} className="rounded-2xl bg-gradient-to-br from-[#0B2E6B] to-[#1B4FA6] p-5 text-white shadow-sm">
              <p className="font-mono text-[11px] uppercase tracking-widest text-[var(--gold)]">{c.k}</p>
              <p className="font-display mt-2 text-3xl font-semibold text-[var(--gold)]">{c.v}</p>
              <p className="mt-1 text-sm text-[var(--gold)]/90">{c.n}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-center text-sm text-[var(--slate)]">Government fees and shipping are extra, at cost, and shown before you pay.</p>
      </section>

      <section className="mx-auto max-w-5xl px-6 py-10">
        <div className="overflow-x-auto rounded-2xl border border-[var(--line)] bg-white/40">
          <table className="w-full text-left text-sm text-[var(--ink)]">
            <caption className="sr-only">Service fees per document</caption>
            <thead>
              <tr className="border-b border-[var(--line)] font-mono text-[11px] uppercase tracking-widest text-[var(--slate)]">
                <th scope="col" className="px-5 py-3">Service</th>
                <th scope="col" className="px-5 py-3">Service fee</th>
                <th scope="col" className="px-5 py-3">Expedited</th>
                <th scope="col" className="px-5 py-3">Standard time</th>
                <th scope="col" className="px-5 py-3">Expedited time</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-[var(--line)]">
                <th scope="row" className="px-5 py-3 font-medium">{ONLINE_NOTARY.label}</th>
                <td className="px-5 py-3">{usd(ONLINE_NOTARY.price)} <span className="text-[var(--slate)]">{ONLINE_NOTARY.note}</span></td>
                <td className="px-5 py-3">—</td>
                <td className="px-5 py-3" colSpan={2}>{ONLINE_NOTARY.standard} — <Link to="/online-notary" className="text-[var(--wax)] underline">book now</Link></td>
              </tr>
              <tr className="border-b border-[var(--line)]">
                <th scope="row" className="px-5 py-3 font-medium">{NOTARY_COPY.label} <span className="font-normal text-[var(--slate)]">(digital document, no video session)</span></th>
                <td className="px-5 py-3">{usd(NOTARY_COPY.price)} <span className="text-[var(--slate)]">{NOTARY_COPY.note}</span></td>
                <td className="px-5 py-3">—</td>
                <td className="px-5 py-3" colSpan={2}>Added when you start an apostille or legalization order</td>
              </tr>
              {Object.values(SERVICE_PRICING).map((s) => (
                <tr key={s.label} className="border-b border-[var(--line)] last:border-0">
                  <th scope="row" className="px-5 py-3 font-medium">{s.label}</th>
                  <td className="px-5 py-3">{usd(s.price)}{s.extra ? <span className="text-[var(--slate)]"> first document, {usd(s.extra)} each additional</span> : null}</td>
                  <td className="px-5 py-3">+{usd(s.expedite)}</td>
                  <td className="px-5 py-3">{s.standard}</td>
                  <td className="px-5 py-3">{s.expedited}</td>
                </tr>
              ))}
              <tr>
                <th scope="row" className="px-5 py-3 font-medium">Local courier (DC, MD &amp; VA)</th>
                <td className="px-5 py-3" colSpan={4}>Instant quote by distance — <Link to="/courier-service" className="text-[var(--wax)] underline">get a price</Link></td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-sm text-[var(--slate)]">
          Not sure what you need or what the government fees will be? <Link to="/guide" className="text-[var(--wax)] underline">Use the guide</Link> for an itemized price for your exact document.
        </p>
      </section>

      <section className="mx-auto max-w-3xl px-6 pb-16">
        <h2 className="font-display text-3xl font-semibold text-[var(--ink)]">Frequently asked questions</h2>
        <div className="mt-6 divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] bg-white/40">
          {FAQ.map((f) => (
            <details key={f.q} className="group px-5 py-4">
              <summary className="cursor-pointer list-none font-medium text-[var(--ink)] marker:content-none">
                <span className="flex items-start justify-between gap-4">
                  {f.q}
                  <span aria-hidden="true" className="text-[var(--wax)] transition-transform group-open:rotate-45">+</span>
                </span>
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-[var(--slate)]">{f.a}</p>
            </details>
          ))}
        </div>
      </section>
    </Layout>
  )
}
