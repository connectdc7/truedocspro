import { Link } from 'react-router-dom'
import Layout from '../components/Layout'
import HeroGraphic from '../components/HeroGraphic'
import HeroVideo from '../components/HeroVideo'

const SHOW_OVERVIEW_VIDEO = true
import ServiceFlipCard from '../components/ServiceFlipCard'
import CountryChecker from '../components/CountryChecker'
import CountryFinder from '../components/CountryFinder'
import { SERVICE_PRICING, ONLINE_NOTARY, usd } from '../lib/pricing'
import { COURIER_FROM_PRICE } from '../lib/courierAreas'
import { NotaryFrontVisual, ApostilleFrontVisual, EmbassyFrontVisual, CourierFrontVisual, OnlineNotaryFrontVisual } from '../components/ServiceFrontVisuals'
import ReviewsSection from '../components/ReviewsSection'
import useDocumentHead from '../lib/useDocumentHead'

const SERVICES = [
  {
    id: 'apostille',
    name: 'Apostille',
    desc: 'Authentication for use in any of the 120+ Hague Convention member countries. One certificate, no embassy visit.',
    turnaround: '3–7 business days',
    definition:
      'An apostille is a standardized certificate — recognized by every member of the 1961 Hague Convention — that authenticates a document for use in another member country, without any embassy visit required. One certificate, accepted everywhere in the Convention.',
    gets: {
      send: 'Your original document, or a scan to start (we tell you which one your document needs)',
      back: 'The document with the state’s apostille certificate attached',
      time: `${SERVICE_PRICING.apostille.standard} (${SERVICE_PRICING.apostille.expedited} expedited)`,
      price: `${usd(SERVICE_PRICING.apostille.price)} for the first document, ${usd(SERVICE_PRICING.apostille.extra)} for each additional, plus government fees at cost`,
    },
    chip: `From ${usd(SERVICE_PRICING.apostille.price)}`,
    points: ['For Hague Convention countries', `${usd(SERVICE_PRICING.apostille.extra)} for each additional document`, 'Track every step online'],
    startCta: { to: '/portal/new', label: 'Start an order' },
    steps: ['Upload', 'We get the apostille', 'You receive it'],
    ctaLabel: 'Start an apostille order', ctaTo: '/portal/new',
  },
  {
    id: 'embassy',
    name: 'Embassy legalization',
    desc: 'Full chain legalization for countries outside the Hague Convention — county, state, and embassy authentication.',
    turnaround: '4–6 weeks',
    definition:
      'For countries that haven\'t joined the Hague Convention, a document needs a full chain of authentication instead of a single apostille: notarization, then state-level authentication, then U.S. State Department authentication, and finally legalization by the destination country\'s own embassy or consulate.',
    gets: {
      send: 'Your original or a certified copy, plus the details of where it will be used',
      back: 'The document legalized through every step, ending with the embassy or consulate',
      time: `${SERVICE_PRICING.embassy.standard} (${SERVICE_PRICING.embassy.expedited} expedited)`,
      price: `From ${usd(SERVICE_PRICING.embassy.price)} per document, plus government and embassy fees at cost`,
    },
    chip: `From ${usd(SERVICE_PRICING.embassy.price)}`,
    points: ['For countries outside the Hague Convention', 'County, state, federal and embassy steps', 'Government fees shown before you pay'],
    startCta: { to: '/portal/new', label: 'Start an order' },
    steps: ['Upload', 'We run the chain', 'You receive it'],
    ctaLabel: 'Start a legalization order', ctaTo: '/portal/new',
  },
  {
    id: 'online',
    name: 'Online notary',
    desc: 'Notarize remotely over live video, from anywhere.',
    turnaround: 'book a time slot',
    definition:
      'A remote online notarization (RON) lets you sign in front of a commissioned Maryland notary over a secure live video session, with identity verification and an electronic notarial record. Pick a time, pay online, and join from your phone or computer. Not every document or destination accepts RON, so check with the receiving party.',
    gets: {
      send: 'A valid photo ID and your document as a PDF, ready to sign on camera',
      back: 'Your notarized document with an electronic notarial record',
      time: 'You pick the time slot, and the session happens by live video',
      price: `${usd(ONLINE_NOTARY.price)} per notarization`,
    },
    chip: `${usd(ONLINE_NOTARY.price)} per notarization`,
    points: ['Live video with a commissioned notary', 'Pick a time, join from any device', 'Notarized PDF delivered online'],
    startCta: { to: '/online-notary', label: 'Book a time' },
    steps: ['Book and pay', 'Meet on video', 'Download it'],
  },
  {
    id: 'courier',
    name: 'Local courier',
    desc: 'Pickup and delivery across DC, Maryland and Virginia.',
    turnaround: 'same-day available',
    definition:
      'Our courier picks up documents or small packages from any address in DC, Maryland or Virginia and delivers them to another — to a client, an office, a Secretary of State, or an embassy. Get an instant price by distance, pay online, and track every step. You don\'t need a notary service to use it.',
    gets: {
      send: 'The pickup and drop-off addresses and what we are carrying',
      back: 'Delivery to the address you chose, with tracking and email updates',
      time: 'Same-day available, chosen when you book',
      price: `From ${COURIER_FROM_PRICE}, priced by distance`,
    },
    chip: `From ${COURIER_FROM_PRICE}`,
    points: ['Pickup and delivery in DC, MD and VA', 'Same-day available', 'Instant price, tracked to the door'],
    startCta: { to: '/courier-service', label: 'Get a quote' },
    steps: ['Get a quote', 'We pick it up', 'We deliver it'],
  },
]

export default function Home() {
  useDocumentHead({
    title: 'Apostille, Online Notary & Courier in DC, MD & VA',
    description:
      'Online notary, apostille, embassy legalization and courier service for Washington, DC, Maryland and Virginia. Submit documents securely online and track every step.',
    path: '/',
  })
  return (
    <Layout>
      {/* Hero */}
      <section className="paper-texture relative overflow-hidden border-b border-[var(--line)]">
        <HeroGraphic className="right-[-120px] top-[-80px] hidden md:block" />
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-20 md:py-28 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="ink-spread font-mono text-xs uppercase tracking-[0.2em] text-[var(--wax)]">
              Online Notary · Apostille · Legalization · Courier
            </p>
            <h1 className="font-display mt-4 text-4xl font-semibold leading-[1.1] text-[var(--ink)] md:text-5xl">
              Where is your document going?
              <span className="text-[#B8860B]"> See every step and the exact price.</span>
            </h1>
            <p className="mt-5 max-w-lg text-[17px] leading-relaxed text-[var(--slate)]">
              Pick the destination country and we show whether you need an apostille or embassy legalization, the steps, the timeline and an itemized price, before you create an account.
            </p>
            <div className="mt-7 max-w-xl rounded-2xl border border-[var(--line)] bg-white/80 p-5 shadow-sm">
              <p className="mb-3 font-mono text-[11px] uppercase tracking-widest text-[var(--slate)]">Requirements by country</p>
              <CountryFinder left compact placeholder="Type a country, like Mexico" />
            </div>
            <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm text-[var(--ink)]">
              <li>Apostilles from {usd(SERVICE_PRICING.apostille.price)}</li>
              <li>Embassy legalization {usd(SERVICE_PRICING.embassy.price)}</li>
              <li>Online notary {usd(ONLINE_NOTARY.price)}</li>
            </ul>
            <p className="mt-3 text-sm text-[var(--slate)]">Government fees and shipping are extra, at cost, and shown before you pay.</p>
            <p className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm">
              <Link to="/portal/new" className="font-medium text-[var(--navy)] underline hover:text-[var(--wax)]">Submit a document</Link>
              <Link to="/online-notary" className="font-medium text-[var(--navy)] underline hover:text-[var(--wax)]">Book an online notary</Link>
              <Link to="/courier-service" className="font-medium text-[var(--navy)] underline hover:text-[var(--wax)]">Get a courier quote</Link>
              <Link to="/guide" className="font-medium text-[var(--navy)] underline hover:text-[var(--wax)]">Not sure what you need?</Link>
            </p>
          </div>
        <div className="relative">
          <div className="mb-4 flex flex-col items-start justify-between gap-3 rounded-xl border border-[var(--line)] bg-white/70 px-5 py-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-lg font-semibold text-[var(--ink)]">Already placed an order?</h2>
              <p className="text-sm text-[var(--slate)]">Check where it is with your order number and email. No login needed.</p>
            </div>
            <Link
              to="/order-status"
              className="whitespace-nowrap rounded-full bg-[var(--navy)] px-6 py-2.5 text-sm font-medium text-[var(--parchment)] transition-colors hover:bg-[var(--wax)]"
            >
              Track my order
            </Link>
          </div>
          {SHOW_OVERVIEW_VIDEO && <HeroVideo className="relative" />}
        </div>
        </div>
      </section>

      {/* Services */}
      <section className="mx-auto max-w-6xl px-6 py-20">
        <div className="flex items-end justify-between gap-6">
          <h2 className="font-display text-3xl font-semibold text-[var(--ink)]">What we process</h2>
          <Link to="/services" className="font-mono text-xs uppercase tracking-widest text-[var(--wax)] hover:underline">
            Full pricing →
          </Link>
        </div>
        <p className="mt-3 text-sm text-[var(--slate)]">Tap any card to see what it actually means.</p>
        <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-6">
          {SERVICES.map((s, i) => (
            <div key={s.id} id={s.id} className="lg:col-span-3">
              <ServiceFlipCard
                name={s.name}
                turnaround={s.turnaround}
                definition={s.definition}
                gets={s.gets}
                steps={s.steps}
                cta={s.ctaTo ? { to: s.ctaTo, label: s.ctaLabel } : null}
                chip={s.chip}
                points={s.points}
                startCta={s.startCta}
                frontVisual={
                  s.id === 'notary' ? <NotaryFrontVisual /> : s.id === 'apostille' ? <ApostilleFrontVisual /> : s.id === 'courier' ? <CourierFrontVisual /> : s.id === 'online' ? <OnlineNotaryFrontVisual /> : <EmbassyFrontVisual />
                }
                checker={
                  s.id === 'apostille' ? (
                    <CountryChecker mode="hague" datalistId="home-country-list-apostille" />
                  ) : s.id === 'embassy' ? (
                    <CountryChecker mode="non-hague" datalistId="home-country-list-embassy" />
                  ) : s.id === 'online' ? (
                    <Link
                      to="/online-notary"
                      onClick={(e) => e.stopPropagation()}
                      className="block rounded-full bg-[var(--wax)] px-4 py-2 text-center text-xs font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)]"
                    >
                      Book an online notary
                    </Link>
                  ) : s.id === 'courier' ? (
                    <Link
                      to="/courier-service"
                      onClick={(e) => e.stopPropagation()}
                      className="block rounded-full bg-[var(--wax)] px-4 py-2 text-center text-xs font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)]"
                    >
                      Get a courier quote
                    </Link>
                  ) : null
                }
              />
            </div>
          ))}
        </div>
      </section>

      {/* Courier */}
      <section className="border-y border-[var(--line)] bg-[var(--parchment-dim)]">
        <div className="mx-auto grid max-w-6xl items-center gap-8 px-6 py-16 md:grid-cols-[1.3fr_1fr]">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-[var(--wax)]">New · Online notary &amp; local courier</p>
            <h2 className="font-display mt-3 text-3xl font-semibold text-[var(--ink)]">Notarize from anywhere. Delivered across DC, MD &amp; VA.</h2>
            <p className="mt-3 max-w-lg text-[var(--slate)]">
              Sign in front of a Maryland-commissioned notary over live video, pick your time and pay online. Need it
              picked up or delivered? Our local courier moves documents and small packages across DC, Maryland and
              Northern Virginia, with an instant price and tracking at every handoff. Use either one on its own.
            </p>
            <div className="mt-6 flex flex-wrap gap-4">
              <Link to="/courier-service" className="rounded-full bg-[var(--wax)] px-7 py-3.5 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)] transition-colors">
                Get a courier quote
              </Link>
              <Link to="/online-notary" className="rounded-full border border-[var(--ink)]/25 px-7 py-3.5 text-sm font-medium text-[var(--ink)] hover:border-[var(--wax)] hover:text-[var(--wax)] transition-colors">
                Book an online notary
              </Link>
              <Link to="/services#courier" className="rounded-full border border-[var(--ink)]/25 px-7 py-3.5 text-sm font-medium text-[var(--ink)] hover:border-[var(--wax)] hover:text-[var(--wax)] transition-colors">
                Learn more
              </Link>
            </div>
          </div>
          <ul className="space-y-3 text-sm text-[var(--ink)]">
            {['Online notary by live video, with a time you choose', 'Instant courier quote from pickup and drop-off addresses', 'Pay securely online', 'Track every step, with email updates'].map((t) => (
              <li key={t} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--wax)]" />
                {t}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Country finder */}
      <section className="border-y border-[var(--navy-dark)] bg-[var(--navy)]">
        <div className="mx-auto max-w-4xl px-6 py-16 text-center">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#E4C766]">Requirements by country</p>
          <h2 className="font-display mt-3 text-3xl font-semibold text-white">Where is your document going?</h2>
          <p className="mx-auto mt-3 mb-8 max-w-lg text-white/90">
            See whether you need an apostille or embassy legalization, the steps, the timeline and an itemized price, before you create an account.
          </p>
          <CountryFinder onGold />
        </div>
      </section>

      {/* Process / status rail */}
      <section className="border-y border-[var(--line)] bg-[var(--parchment-dim)]">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <h2 className="font-display text-3xl font-semibold text-[var(--ink)]">How a document moves through us</h2>
          <div className="status-rail relative mt-14 grid grid-cols-2 gap-y-10 md:grid-cols-4 md:gap-y-0">
            {[
              ['Received', 'We confirm your upload and check it against requirements for your destination country.'],
              ['In process', 'Notarized, authenticated, or sent to the relevant embassy — tracked in real time.'],
              ['Ready', 'Your certified document is ready for pickup, mail, or secure download.'],
              ['Shipped / Returned', 'On its way to you, or already downloaded from your portal.'],
            ].map(([title, desc], i) => (
              <div key={title} className="relative flex flex-col items-start gap-3 pt-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-[var(--wax)] bg-[var(--parchment)] font-mono text-xs text-[var(--wax)]">
                  {i + 1}
                </span>
                <h3 className="font-display text-base font-semibold text-[var(--ink)]">{title}</h3>
                <p className="max-w-[220px] text-sm text-[var(--slate)]">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <ReviewsSection />

      {/* CTA */}
      <section className="mx-auto max-w-6xl px-6 py-20 text-center">
        <h2 className="font-display text-3xl font-semibold text-[var(--ink)] md:text-4xl">
          Every document and delivery gets a paper trail you can actually see.
        </h2>
        <p className="mx-auto mt-4 max-w-lg text-[var(--slate)]">
          Create a free account to submit a document, or book an online notary or courier in minutes. Track it all in one place.
        </p>
        <Link
          to="/portal/new"
          className="mt-8 inline-block rounded-full bg-[var(--wax)] px-8 py-4 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)] transition-colors"
        >
          Get started
        </Link>
      </section>
    </Layout>
  )
}
