import { Link, useParams } from 'react-router-dom'
import Layout from '../components/Layout'
import GuideTool from '../components/GuideTool'
import CountryFinder from '../components/CountryFinder'
import useDocumentHead from '../lib/useDocumentHead'
import { EMBASSY_COUNTRIES, HAGUE_COUNTRIES } from '../lib/countries'
import { SERVICE_PRICING, slugify, usd } from '../lib/pricing'

export default function CountryPage() {
  const { slug } = useParams()
  const country = EMBASSY_COUNTRIES.find((c) => slugify(c) === slug)
  const isHague = country ? HAGUE_COUNTRIES.includes(country) : false
  const sp = SERVICE_PRICING[isHague ? 'apostille' : 'embassy']
  const title = country
    ? isHague ? `Apostille for ${country}` : `Embassy Legalization for ${country}`
    : 'Country not found'

  useDocumentHead({
    title,
    description: country
      ? isHague
        ? `${country} accepts apostilles. See the steps, timeline and itemized price to get your U.S. document apostilled for use in ${country}.`
        : `${country} requires full embassy legalization. See the steps, timeline and itemized price to legalize your U.S. document for ${country}.`
      : 'Document authentication by country.',
    path: `/countries/${slug}`,
  })

  if (!country) {
    return (
      <Layout>
        <section className="mx-auto max-w-xl px-6 py-24 text-center">
          <p className="text-[var(--ink)]">We couldn’t find that country.</p>
          <Link to="/countries" className="mt-4 inline-block text-[var(--wax)] underline">See all countries</Link>
        </section>
      </Layout>
    )
  }

  return (
    <Layout>
      <section className="relative overflow-hidden bg-gradient-to-br from-[#0B2E6B] via-[#123F8C] to-[#1B4FA6] px-6 py-12 text-center text-white">
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full border border-white/10" />
        <div aria-hidden="true" className="pointer-events-none absolute -left-12 -bottom-20 h-56 w-56 rounded-full border border-white/10" />
        <p className="relative font-mono text-xs uppercase tracking-[0.2em] text-[var(--gold)]">
          {isHague ? 'Hague Apostille Convention member' : 'Embassy legalization required'}
        </p>
        <h1 className="font-display relative mx-auto mt-3 max-w-2xl text-4xl font-semibold">{title}</h1>
        <p className="relative mx-auto mt-4 max-w-xl text-white/80">
          {isHague
            ? `${country} is a member of the Hague Apostille Convention, so your U.S. document needs a single apostille from the issuing state — no embassy visit.`
            : `${country} is not a member of the Hague Apostille Convention, so your U.S. document needs a chain of authentication ending with ${country}’s embassy or consulate.`}
        </p>
        <ul className="relative mx-auto mt-6 flex max-w-2xl flex-wrap justify-center gap-2 text-sm">
          {[`From ${usd(sp.price)} per document`, `${sp.standard} standard`, `${sp.expedited} expedited`, 'Track every step online'].map((t) => (
            <li key={t} className="rounded-full border border-white/25 bg-white/10 px-4 py-1.5">{t}</li>
          ))}
        </ul>
      </section>

      <section className="mx-auto max-w-5xl space-y-12 px-6 py-12">
        <GuideTool initialCountry={country} />

        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-[var(--line)] bg-white/40 p-6">
            <h2 className="font-display text-xl font-semibold text-[var(--ink)]">What to expect</h2>
            <ul className="mt-3 space-y-2 text-sm text-[var(--ink)]">
              <li>Service fee: {sp.extra ? `${usd(sp.price)} for the first document and ${usd(sp.extra)} for each additional one` : `${usd(sp.price)} per document`} (expedited +{usd(sp.expedite)} per document).</li>
              <li>Typical turnaround: {sp.standard} ({sp.expedited} expedited).</li>
              <li>Government and shipping fees are passed through at cost and shown before you pay.</li>
              <li>Track every step online from received to returned.</li>
            </ul>
          </div>
          <div className="rounded-2xl border border-[var(--line)] bg-white/40 p-6 text-sm text-[var(--ink)]">
            <h2 className="font-display text-xl font-semibold">Good to know</h2>
            <p className="mt-3 text-[var(--slate)]">
              Requirements for {country} can change, and the receiving agency makes the final decision on acceptance.
              If you’re unsure which documents qualify, <Link to="/contact" className="text-[var(--wax)] underline">ask us</Link> before you order.
            </p>
            <p className="mt-3 text-[var(--slate)]">
              Need it picked up locally in DC, Maryland or Virginia? Try our <Link to="/courier-service" className="text-[var(--wax)] underline">courier service</Link>.
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-[#0B2E6B] via-[#123F8C] to-[#1B4FA6] p-8 text-center text-white shadow-sm">
          <h2 className="font-display text-2xl font-semibold text-[var(--gold)]">Ready to get started?</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-white/85">
            Create a free account, upload your document and we handle {isHague ? 'the apostille' : 'the legalization'} for {country}.
          </p>
          <Link to="/portal/new" className="mt-5 inline-block rounded-full bg-[var(--gold)] px-8 py-3.5 text-sm font-semibold text-[var(--navy)] hover:bg-white transition-colors">
            Submit a document
          </Link>
        </div>

        <div className="text-center">
          <h2 className="font-display text-xl font-semibold text-[var(--ink)]">Sending to another country?</h2>
          <div className="mt-5"><CountryFinder compact exclude={country} /></div>
        </div>
      </section>
    </Layout>
  )
}
