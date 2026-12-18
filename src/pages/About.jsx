import { Link } from 'react-router-dom'
import Layout from '../components/Layout'
import useDocumentHead from '../lib/useDocumentHead'
import { SITE_INFO } from '../lib/siteInfo'

export default function About() {
  useDocumentHead({
    title: 'About True Doc Pros',
    description: 'True Doc Pros is an online notary, apostille, embassy legalization and courier service for DC, Maryland and Virginia, built around transparency and tracking.',
    path: '/about',
  })
  const credentials = [SITE_INFO.notaryCommission, SITE_INFO.bonded, SITE_INFO.insurance].filter(Boolean)
  return (
    <Layout>
      <section className="border-b border-[var(--line)] px-6 py-14 text-center">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-[var(--wax)]">About us</p>
        <h1 className="font-display mx-auto mt-3 max-w-2xl text-4xl font-semibold text-[var(--ink)]">
          A document service you can actually see working.
        </h1>
      </section>

      <section className="mx-auto max-w-5xl px-6 pt-12">
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            ['See every step', 'A live status for every document, and a timestamped log for every courier handoff.'],
            ['Prices up front', 'Service fees are fixed, and government fees are shown before you pay.'],
            ['Local and online', 'Online notary from anywhere, plus pickup and delivery across DC, Maryland and Virginia.'],
          ].map(([t, d]) => (
            <div key={t} className="rounded-2xl bg-gradient-to-br from-[#0B2E6B] to-[#1B4FA6] p-6 text-white shadow-sm">
              <h2 className="font-display text-xl font-semibold">{t}</h2>
              <p className="mt-2 text-sm leading-relaxed text-white/80">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto grid max-w-4xl gap-10 px-6 py-14 md:grid-cols-[1fr_2fr]">
        <div className="space-y-4">
          {SITE_INFO.ownerPhoto && (
            <img src={SITE_INFO.ownerPhoto} alt={SITE_INFO.ownerName || 'Founder of True Doc Pros'} className="w-full rounded-2xl border border-[var(--line)] object-cover" loading="lazy" />
          )}
          {SITE_INFO.ownerName && (
            <div>
              <p className="font-display text-lg font-semibold text-[var(--ink)]">{SITE_INFO.ownerName}</p>
              {SITE_INFO.ownerTitle && <p className="text-sm text-[var(--slate)]">{SITE_INFO.ownerTitle}</p>}
            </div>
          )}
          {credentials.length > 0 && (
            <ul className="space-y-1 text-sm text-[var(--ink)]">
              {credentials.map((c) => <li key={c}>✓ {c}</li>)}
            </ul>
          )}
          {(SITE_INFO.phone || SITE_INFO.address || SITE_INFO.hours) && (
            <div className="space-y-1 text-sm text-[var(--slate)]">
              {SITE_INFO.address && <p>{SITE_INFO.address}</p>}
              {SITE_INFO.hours && <p>{SITE_INFO.hours}</p>}
              {SITE_INFO.phone && <p><a href={`tel:${SITE_INFO.phone}`} className="text-[var(--wax)] underline">{SITE_INFO.phone}</a></p>}
            </div>
          )}
        </div>
        <div className="space-y-5 text-[15px] leading-relaxed text-[var(--ink)]">
          <p>
            True Doc Pros handles apostilles and embassy legalization for individuals and businesses. We notarize online by live
            video with a Maryland-commissioned notary, or as a true copy of a digitally signed document, and run a local courier service across
            Washington, DC, Maryland and Virginia.
          </p>
          <p>
            Getting a document authenticated for use abroad is usually opaque: you send papers away and wait. We built the
            opposite. Every document gets a status you can follow online, every fee is shown before you pay, and every courier
            handoff is logged with a timestamp and proof.
          </p>
          <h2 className="font-display pt-2 text-2xl font-semibold">How we protect you</h2>
          <ul className="list-disc space-y-2 pl-5 text-[var(--slate)]">
            <li>Staff sign-ins are protected with two-step verification.</li>
            <li>Documents are stored privately and visible only to you and the authorized staff handling your order.</li>
            <li>Payments are handled by Stripe. We never see or store your card number.</li>
            <li>Courier handoffs are recorded in an append-only chain-of-custody log.</li>
          </ul>
          <p className="pt-2">
            Questions? <Link to="/contact" className="text-[var(--wax)] underline">Get in touch</Link>, or see our <Link to="/pricing" className="text-[var(--wax)] underline">pricing and FAQ</Link>.
          </p>
        </div>
      </section>
    </Layout>
  )
}
