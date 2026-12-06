import Layout from '../components/Layout'
import GuideTool from '../components/GuideTool'
import useDocumentHead from '../lib/useDocumentHead'

export default function Guide() {
  useDocumentHead({
    title: 'What does my document need? Apostille & Legalization Guide',
    description:
      'Choose the destination country and issuing state to see whether you need an apostille or embassy legalization, the exact steps, and an itemized price.',
    path: '/guide',
  })
  return (
    <Layout>
      <section className="border-b border-[var(--line)] px-6 py-14 text-center">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-[var(--wax)]">Document guide</p>
        <h1 className="font-display mx-auto mt-3 max-w-2xl text-4xl font-semibold text-[var(--ink)]">
          What does my document need — and what will it cost?
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-[var(--slate)]">
          Tell us where it’s going. We show the exact route and an itemized price before you create an account.
        </p>
      </section>
      <section className="mx-auto max-w-5xl px-6 py-12">
        <GuideTool />
      </section>
    </Layout>
  )
}
