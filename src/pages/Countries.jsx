import { Link } from 'react-router-dom'
import Layout from '../components/Layout'
import CountryFinder from '../components/CountryFinder'
import useDocumentHead from '../lib/useDocumentHead'
import { HAGUE_COUNTRIES, NON_HAGUE_COUNTRIES } from '../lib/countries'
import { slugify } from '../lib/pricing'

function List({ title, countries }) {
  return (
    <div>
      <h2 className="font-display text-2xl font-semibold text-[var(--ink)]">{title}</h2>
      <ul className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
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
      <section className="border-b border-[var(--line)] px-6 py-14 text-center">
        <h1 className="font-display mx-auto max-w-2xl text-4xl font-semibold text-[var(--ink)]">Requirements by country</h1>
        <p className="mx-auto mt-4 max-w-xl text-[var(--slate)]">Pick your destination to see the steps, timeline and price.</p>
        <div className="mt-8"><CountryFinder /></div>
      </section>
      <section className="mx-auto max-w-5xl space-y-12 px-6 py-12">
        <List title="Apostille countries (Hague Convention)" countries={HAGUE_COUNTRIES} />
        <List title="Embassy legalization countries" countries={NON_HAGUE_COUNTRIES} />
      </section>
    </Layout>
  )
}
