import { Link } from 'react-router-dom'
import Layout from '../components/Layout'
import CountryFinder from '../components/CountryFinder'
import useDocumentHead from '../lib/useDocumentHead'
import { HAGUE_COUNTRIES, NON_HAGUE_COUNTRIES } from '../lib/countries'
import { slugify } from '../lib/pricing'

function List({ title, countries, note }) {
  return (
    <div className="rounded-2xl border border-[var(--line)] bg-white p-6 shadow-sm md:p-8">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-2xl font-semibold text-[var(--ink)]">{title}</h2>
        <span className="rounded-full bg-[var(--gold)] px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wide text-[var(--navy)]">{countries.length} countries</span>
      </div>
      <p className="mt-1 text-sm text-[var(--slate)]">{note}</p>
      <ul className="mt-4 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-4">
        {countries.map((c) => (
          <li key={c}><Link to={`/countries/${slugify(c)}`} className="inline-block py-1.5 text-[var(--ink)] hover:text-[var(--wax)] hover:underline">{c}</Link></li>
        ))}
      </ul>
    </div>
  )
}

export default function Countries() {
  useDocumentHead({
    title: 'Apostille & Embassy Legalization by Country',
    description: 'Find out whether your destination country accepts an apostille or requires embassy legalization, with steps and pricing for each.',
    path: '/countries',
  })
  return (
    <Layout>
      <section className="relative overflow-hidden bg-gradient-to-br from-[#0B2E6B] via-[#123F8C] to-[#1B4FA6] px-6 py-12 text-center text-white">
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full border border-white/10" />
        <div aria-hidden="true" className="pointer-events-none absolute -left-12 -bottom-20 h-56 w-56 rounded-full border border-white/10" />
        <h1 className="font-display relative mx-auto max-w-2xl text-4xl font-semibold">Requirements by country</h1>
        <p className="relative mx-auto mt-4 max-w-xl text-white/80">Pick your destination to see the steps, timeline and price.</p>
        <div className="relative mt-8"><CountryFinder onGold /></div>
      </section>
      <section className="mx-auto max-w-6xl space-y-8 px-6 py-12">
        <List title="Apostille countries (Hague Convention)" note="One apostille from the issuing state. No embassy visit." countries={HAGUE_COUNTRIES} />
        <List title="Embassy legalization countries" note="Full chain of authentication ending at the country’s embassy or consulate." countries={NON_HAGUE_COUNTRIES} />
      </section>
    </Layout>
  )
}
