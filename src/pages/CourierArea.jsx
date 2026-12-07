import { Link, useParams } from 'react-router-dom'
import Layout from '../components/Layout'
import useDocumentHead from '../lib/useDocumentHead'
import useJsonLd from '../lib/jsonLd'
import { COURIER_AREAS, COURIER_FAQ, COURIER_FROM_PRICE, courierAreaBySlug } from '../lib/courierAreas'

const BASE = 'https://truedocpros.com'

export default function CourierArea() {
  const { slug } = useParams()
  const area = courierAreaBySlug(slug)

  useDocumentHead({
    title: area ? area.h1 : 'Courier area not found',
    description: area ? area.description : 'Courier service areas.',
    path: `/courier/${slug}`,
    noindex: !area,
  })

  const faq = area ? COURIER_FAQ(area) : []
  useJsonLd(
    `courier-${slug}`,
    area
      ? {
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'Service',
              name: area.h1,
              serviceType: 'Courier service',
              description: area.description,
              url: `${BASE}/courier/${area.slug}`,
              provider: { '@type': 'ProfessionalService', '@id': `${BASE}/#business`, name: 'True Doc Pros', url: BASE },
              areaServed: [{ '@type': area.kind === 'city' ? 'City' : 'AdministrativeArea', name: area.name }, ...area.places.map((p) => ({ '@type': 'Place', name: p }))],
            },
            {
              '@type': 'FAQPage',
              mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
            },
            {
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: BASE },
                { '@type': 'ListItem', position: 2, name: 'Courier service', item: `${BASE}/courier-service` },
                { '@type': 'ListItem', position: 3, name: area.name, item: `${BASE}/courier/${area.slug}` },
              ],
            },
          ],
        }
      : null
  )

  if (!area) {
    return (
      <Layout>
        <div className="mx-auto max-w-3xl px-6 py-20">
          <h1 className="font-display text-3xl font-semibold text-[var(--ink)]">Courier area not found</h1>
          <Link to="/courier-service" className="mt-4 inline-block text-[var(--wax)] underline">Get a courier quote</Link>
        </div>
      </Layout>
    )
  }

  const nearby = area.nearby.map((s) => COURIER_AREAS.find((a) => a.slug === s)).filter(Boolean)

  return (
    <Layout>
      <section className="border-b border-[var(--line)]">
        <div className="mx-auto max-w-4xl px-6 py-16">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-[var(--wax)]">Courier · {area.name}</p>
          <h1 className="font-display mt-3 text-4xl font-semibold leading-tight text-[var(--ink)]">{area.h1}</h1>
          <p className="mt-5 max-w-2xl text-[17px] leading-relaxed text-[var(--slate)]">{area.intro}</p>
          <p className="mt-4 font-mono text-sm text-[var(--wax)]">Trips from {COURIER_FROM_PRICE} · exact price in seconds</p>
          <div className="mt-6 flex flex-wrap gap-4">
            <Link to="/courier-service" className="rounded-full bg-[var(--wax)] px-7 py-3.5 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)] transition-colors">Get an instant quote</Link>
            <Link to="/online-notary" className="rounded-full border border-[var(--ink)]/25 px-7 py-3.5 text-sm font-medium text-[var(--ink)] hover:border-[var(--wax)] hover:text-[var(--wax)] transition-colors">Need a notary too?</Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-6 py-14">
        <h2 className="font-display text-2xl font-semibold text-[var(--ink)]">What we deliver from {area.short}</h2>
        <ul className="mt-5 space-y-3 text-[15px] text-[var(--ink)]">
          {area.uses.map((u) => (
            <li key={u} className="flex items-start gap-2">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--wax)]" />
              {u}
            </li>
          ))}
        </ul>

        <h2 className="font-display mt-12 text-2xl font-semibold text-[var(--ink)]">How it works</h2>
        <ol className="mt-5 grid gap-4 sm:grid-cols-2">
          {[
            ['Get a quote', 'Enter the pickup and drop-off addresses and see your exact price in seconds.'],
            ['Book and pay', 'Pick a pickup date and time window, and pay securely online.'],
            ['Track it', 'Follow every step: assigned, on the way, picked up, delivered.'],
            ['Proof of delivery', 'Each handoff is logged with a timestamp, plus a signature or photo.'],
          ].map(([t, d], i) => (
            <li key={t} className="rounded-2xl border border-[var(--line)] bg-white/40 p-5">
              <p className="font-mono text-xs text-[var(--wax)]">Step {i + 1}</p>
              <h3 className="font-display mt-1 text-lg font-semibold text-[var(--ink)]">{t}</h3>
              <p className="mt-1 text-sm text-[var(--slate)]">{d}</p>
            </li>
          ))}
        </ol>

        <h2 className="font-display mt-12 text-2xl font-semibold text-[var(--ink)]">Neighborhoods we pick up from</h2>
        <ul className="mt-4 flex flex-wrap gap-2">
          {area.places.map((p) => (
            <li key={p} className="rounded-full border border-[var(--line)] bg-white/50 px-4 py-1.5 text-sm text-[var(--ink)]">{p}</li>
          ))}
        </ul>
      </section>

      <section className="mx-auto max-w-4xl px-6 pb-14">
        <h2 className="font-display text-2xl font-semibold text-[var(--ink)]">Common questions</h2>
        <div className="mt-5 divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] bg-white/40">
          {faq.map(([q, a]) => (
            <div key={q} className="p-5">
              <h3 className="font-medium text-[var(--ink)]">{q}</h3>
              <p className="mt-1 text-sm leading-relaxed text-[var(--slate)]">{a}</p>
            </div>
          ))}
        </div>
        <p className="mt-8 text-sm text-[var(--slate)]">
          Courier also in:{' '}
          {nearby.map((o, i) => (
            <span key={o.slug}>
              <Link to={`/courier/${o.slug}`} className="text-[var(--wax)] underline">{o.name}</Link>
              {i < nearby.length - 1 ? ' · ' : ''}
            </span>
          ))}
          {' · '}
          <Link to="/courier-service" className="text-[var(--wax)] underline">All courier service</Link>
        </p>
      </section>
    </Layout>
  )
}
