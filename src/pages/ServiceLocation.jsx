import { Link, useParams } from 'react-router-dom'
import Layout from '../components/Layout'
import useDocumentHead from '../lib/useDocumentHead'
import useJsonLd from '../lib/jsonLd'
import { RON_AREAS, RON_FAQ, LEGAL_AREAS, LEGAL_FAQ } from '../lib/serviceAreas'

const BASE = 'https://truedocpros.com'

const CONFIG = {
  ron: {
    areas: RON_AREAS, faq: RON_FAQ, base: '/online-notary', label: 'Online notary', serviceType: 'Remote online notarization',
    cta: ['Book an online notary', '/online-notary'], alt: ['Need it delivered too?', '/courier-service'],
  },
  legalization: {
    areas: LEGAL_AREAS, faq: LEGAL_FAQ, base: '/embassy-legalization', label: 'Embassy legalization', serviceType: 'Embassy legalization',
    cta: ['Check your country', '/countries'], alt: ['Submit a document', '/signup'],
  },
}

export default function ServiceLocation({ kind }) {
  const { slug } = useParams()
  const c = CONFIG[kind]
  const area = c.areas.find((a) => a.slug === slug)

  useDocumentHead({
    title: area ? area.h1 : 'Page not found',
    description: area ? area.description : 'Service areas.',
    path: `${c.base}/${slug}`,
    noindex: !area,
  })
  const faq = area ? c.faq(area) : []
  useJsonLd(
    `${kind}-${slug}`,
    area
      ? {
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'Service',
              name: area.h1,
              serviceType: c.serviceType,
              description: area.description,
              url: `${BASE}${c.base}/${area.slug}`,
              provider: { '@type': 'ProfessionalService', '@id': `${BASE}/#business`, name: 'True Doc Pros', url: BASE },
              areaServed: { '@type': area.kind === 'city' ? 'City' : 'AdministrativeArea', name: area.name },
            },
            { '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
            {
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: BASE },
                { '@type': 'ListItem', position: 2, name: c.label, item: `${BASE}${c.base === '/online-notary' ? '/online-notary' : '/services'}` },
                { '@type': 'ListItem', position: 3, name: area.name, item: `${BASE}${c.base}/${area.slug}` },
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
          <h1 className="font-display text-3xl font-semibold text-[var(--ink)]">Page not found</h1>
          <Link to="/services" className="mt-4 inline-block text-[var(--wax)] underline">See all services</Link>
        </div>
      </Layout>
    )
  }
  const others = c.areas.filter((a) => a.slug !== area.slug && (a.kind === 'region' || a.state === area.state || area.kind === 'region')).slice(0, 8)

  return (
    <Layout>
      <section className="border-b border-[var(--line)]">
        <div className="mx-auto max-w-4xl px-6 py-16">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-[var(--wax)]">{c.label} · {area.name}</p>
          <h1 className="font-display mt-3 text-4xl font-semibold leading-tight text-[var(--ink)]">{area.h1}</h1>
          <p className="mt-5 max-w-2xl text-[17px] leading-relaxed text-[var(--slate)]">{area.intro}</p>
          <div className="mt-8 flex flex-wrap gap-4">
            <Link to={c.cta[1]} className="rounded-full bg-[var(--wax)] px-7 py-3.5 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)] transition-colors">{c.cta[0]}</Link>
            <Link to={c.alt[1]} className="rounded-full border border-[var(--ink)]/25 px-7 py-3.5 text-sm font-medium text-[var(--ink)] hover:border-[var(--wax)] hover:text-[var(--wax)] transition-colors">{c.alt[0]}</Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-6 py-14">
        {kind === 'ron' ? (
          <>
            <h2 className="font-display text-2xl font-semibold text-[var(--ink)]">What people notarize online</h2>
            <ul className="mt-5 space-y-3 text-[15px] text-[var(--ink)]">
              {area.uses.map((u) => (
                <li key={u} className="flex items-start gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--wax)]" />{u}</li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <h2 className="font-display text-2xl font-semibold text-[var(--ink)]">The legalization chain</h2>
            <ol className="mt-5 grid gap-4 sm:grid-cols-2">
              {area.steps.map(([t, d], i) => (
                <li key={t} className="rounded-2xl border border-[var(--line)] bg-white/40 p-5">
                  <p className="font-mono text-xs text-[var(--wax)]">Step {i + 1}</p>
                  <h3 className="font-display mt-1 text-lg font-semibold text-[var(--ink)]">{t}</h3>
                  <p className="mt-1 text-sm text-[var(--slate)]">{d}</p>
                </li>
              ))}
            </ol>
          </>
        )}

        <h2 className="font-display mt-12 text-2xl font-semibold text-[var(--ink)]">Common questions</h2>
        <div className="mt-5 divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] bg-white/40">
          {faq.map(([q, a]) => (
            <div key={q} className="p-5">
              <h3 className="font-medium text-[var(--ink)]">{q}</h3>
              <p className="mt-1 text-sm leading-relaxed text-[var(--slate)]">{a}</p>
            </div>
          ))}
        </div>
        <p className="mt-8 text-sm text-[var(--slate)]">
          Also:{' '}
          {others.map((o, i) => (
            <span key={o.slug}>
              <Link to={`${c.base}/${o.slug}`} className="text-[var(--wax)] underline">{c.label} in {o.name}</Link>
              {i < others.length - 1 ? ' · ' : ''}
            </span>
          ))}
          {' · '}
          <Link to={`/courier/${area.slug}`} className="text-[var(--wax)] underline">Courier in {area.name}</Link>
        </p>
      </section>
    </Layout>
  )
}
