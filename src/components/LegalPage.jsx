import Layout from './Layout'
import useDocumentHead from '../lib/useDocumentHead'

export default function LegalPage({ title, path, updated, children }) {
  useDocumentHead({ title, description: `${title} for True Doc Pros.`, path })
  return (
    <Layout>
      <section className="border-b border-[var(--line)] px-6 py-12 text-center">
        <h1 className="font-display text-4xl font-semibold text-[var(--ink)]">{title}</h1>
        <p className="mt-2 font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Last updated {updated}</p>
      </section>
      <article className="mx-auto max-w-3xl space-y-4 px-6 py-12 text-[15px] leading-relaxed text-[var(--ink)] [&_h2]:font-display [&_h2]:mt-8 [&_h2]:text-2xl [&_h2]:font-semibold [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5 [&_a]:text-[var(--wax)] [&_a]:underline">
        {children}
      </article>
    </Layout>
  )
}
