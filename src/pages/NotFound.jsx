import { Link } from 'react-router-dom'
import Layout from '../components/Layout'
import useDocumentHead from '../lib/useDocumentHead'

export default function NotFound() {
  useDocumentHead({ title: 'Page not found', description: 'That page could not be found.', path: '/404', noindex: true })
  return (
    <Layout>
      <section className="mx-auto max-w-xl px-6 py-24 text-center">
        <p className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Error 404</p>
        <h1 className="mt-2 font-display text-3xl font-semibold text-[var(--ink)]">We couldn’t find that page.</h1>
        <p className="mt-3 text-sm text-[var(--slate)]">The link may be old or mistyped. Here are the most useful places to go next.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link to="/" className="rounded-full bg-[var(--navy)] px-6 py-3 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax)]">Home</Link>
          <Link to="/services" className="rounded-full border border-[var(--navy)] px-6 py-3 text-sm font-medium text-[var(--navy)] hover:bg-[var(--navy)] hover:text-[var(--parchment)]">Services</Link>
          <Link to="/contact" className="rounded-full border border-[var(--navy)] px-6 py-3 text-sm font-medium text-[var(--navy)] hover:bg-[var(--navy)] hover:text-[var(--parchment)]">Contact us</Link>
        </div>
      </section>
    </Layout>
  )
}
