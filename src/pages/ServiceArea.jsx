import { Link, useParams } from 'react-router-dom'
import Layout from '../components/Layout'
import useDocumentHead from '../lib/useDocumentHead'
import useJsonLd from '../lib/jsonLd'
import { AREAS, AREA_FAQ } from '../lib/areas'

const BASE = 'https://truedocpros.com'

export default function ServiceArea() {
  const { slug } = useParams()
  const area = AREAS.find((a) => a.slug === slug)

  useDocumentHead({
    title: area ? area.title : 'Service area not found',
    description: area ? area.description : 'Service areas.',
    path: `/areas/${slug}`,
    noindex: !area,
  })

  const faq = area ? AREA_FAQ(area) : []
  useJsonLd(
    `area-${slug}`,
    area
      ? {
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'ProfessionalService',
              '@id': `${BASE}/#business`,
              name: 'True Doc Pros',
              url: BASE,
              image: `${BASE}/og-image.png`,
              areaServed: [
                { '@type': 'AdministrativeArea', name: area.state },
                ...area.places.map((p) => ({ '@type': 'City', name: p })),
              ],
              makesOffer: ['Notary', 'Remote online notary', 'Apostille', 'Embassy legalization', 'Courier delivery'].map((n) => ({
                '@type': 'Offer',
                itemOffered: { '@type': 'Service', name: n },
              })),
            },
            {
              '@type': 'FAQPage',
              mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
            },
            {
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: BASE },
                { '@type': 'ListItem', position: 2, name: area.short, item: `${BASE}/areas/${area.slug}` },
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
          <h1 className="font-display text-3xl font-semibold text-[var(--ink)]">Service area not found</h1>
          <Link to="/services" className="mt-4 inline-block text-[var(--wax)] underline">See all services</Link>
        </div>
      </Layout>
    )
  }

  const others = AREAS.filter((a) => a.slug !== area.slug)
  const cards = [
    ['Notary', 'In-person and mobile notarization for signatures, acknowledgments and jurat certificates.', '/services#notary'],
    ['Online notary', 'Sign by live video with a Maryland-commissioned remote notary. Book a time and pay online.', `/online-notary/${area.slug}`],
    ['Apostille', 'State and federal apostilles for use in Hague Convention countries.', '/services#apostille'],
    ['Embassy legalization', 'Full-chain legalization for countries outside the Hague Convention.', `/embassy-legalization/${area.slug}`],
    ['Local courier', `Same-day pickup and delivery across ${area.short} and the DC, Maryland and Virginia region.`, `/courier/${area.slug}`],
  ]

  return (
    <Layout>
      <section className="border-b border-[var(--line)]">
        <div className="mx-auto max-w-4xl px-6 py-16">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-[var(--wax)]">Serving {area.short}</p>
          <h1 className="font-display mt-3 text-4xl font-semibold leading-tight text-[var(--ink)]">{area.title}</h1>
          <p className="mt-5 max-w-2xl text-[17px] leading-relaxed text-[var(--slate)]">{area.blurb}</p>
          <div className="mt-8 flex flex-wrap gap-4">
            <Link to="/signup" className="rounded-full bg-[var(--navy)] px-7 py-3.5 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax)] transition-colors">Submit a document</Link>
            <Link to="/courier-service" className="rounded-full border border-[var(--ink)]/25 px-7 py-3.5 text-sm font-medium text-[var(--ink)] hover:border-[var(--wax)] hover:text-[var(--wax)] transition-colors">Get a courier quote</Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-6 py-14">
        <h2 className="font-display text-2xl font-semibold text-[var(--ink)]">What we do in {area.short}</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {cards.map(([t, d, to]) => (
            <Link key={t} to={to} className="rounded-2xl border border-[var(--line)] bg-white/40 p-5 hover:border-[var(--wax)] transition-colors">
              <h3 className="font-display text-lg font-semibold text-[var(--ink)]">{t}</h3>
              <p className="mt-1 text-sm text-[var(--slate)]">{d}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-6 pb-4">
        <h2 className="font-display text-2xl font-semibold text-[var(--ink)]">Where {area.short} documents are authenticated</h2>
        <p className="mt-3 text-[15px] leading-relaxed text-[var(--slate)]">{area.authority.detail}</p>
        <h2 className="font-display mt-10 text-2xl font-semibold text-[var(--ink)]">Areas we serve</h2>
        <ul className="mt-4 flex flex-wrap gap-2">
          {area.places.map((p) => (
            <li key={p} className="rounded-full border border-[var(--line)] bg-white/50 px-4 py-1.5 text-sm text-[var(--ink)]">{p}</li>
          ))}
        </ul>
      </section>

      <section className="mx-auto max-w-4xl px-6 py-14">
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
          Also serving:{' '}
          {others.map((o, i) => (
            <span key={o.slug}>
              <Link to={`/areas/${o.slug}`} className="text-[var(--wax)] underline">{o.short}</Link>
              {i < others.length - 1 ? ' · ' : ''}
            </span>
          ))}
        </p>
      </section>
    </Layout>
  )
}
