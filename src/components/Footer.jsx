import { Link } from 'react-router-dom'
import SealGraphic from './SealGraphic'

export default function Footer() {
  return (
    <footer className="border-t border-[var(--line)] bg-[var(--parchment-dim)]">
      <div className="mx-auto max-w-6xl px-6 py-12 grid gap-10 md:grid-cols-4">
        <div>
          <SealGraphic size={56} large />
          <span className="mt-3 block font-display text-lg font-semibold text-[var(--ink)]">
            True Doc <span className="text-[var(--wax)]" style={{ filter: 'drop-shadow(0px 0.6px 0.4px rgba(0,0,0,0.25))' }}>Pros</span>
          </span>
          <p className="mt-3 text-sm text-[var(--slate)] max-w-xs">
            Online notary, apostille, embassy legalization and local courier, with a paper trail you can see.
          </p>
        </div>
        <div>
          <h4 className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Services</h4>
          <ul className="mt-3 space-y-2 text-sm">
                        <li><Link to="/services#apostille" className="hover:text-[var(--wax)]">Apostille</Link></li>
            <li><Link to="/services#embassy" className="hover:text-[var(--wax)]">Embassy legalization</Link></li>
            <li><Link to="/courier-service" className="hover:text-[var(--wax)]">Local courier</Link></li>
            <li><Link to="/online-notary" className="hover:text-[var(--wax)]">Online notary</Link></li>
            <li><Link to="/online-notary/maryland" className="hover:text-[var(--wax)]">Online notary in Maryland</Link></li>
            <li><Link to="/embassy-legalization/washington-dc" className="hover:text-[var(--wax)]">Legalization in DC</Link></li>
            <li><Link to="/courier/washington-dc" className="hover:text-[var(--wax)]">Courier in DC</Link></li>
            <li><Link to="/courier/maryland" className="hover:text-[var(--wax)]">Courier in Maryland</Link></li>
            <li><Link to="/courier/virginia" className="hover:text-[var(--wax)]">Courier in Virginia</Link></li>
            <li><Link to="/guide" className="hover:text-[var(--wax)]">What do I need?</Link></li>
            <li><Link to="/how-it-works" className="hover:text-[var(--wax)]">How it works</Link></li>
            <li><Link to="/pricing" className="hover:text-[var(--wax)]">Pricing &amp; FAQ</Link></li>
            <li><Link to="/countries" className="hover:text-[var(--wax)]">By country</Link></li>
            <li><Link to="/blog" className="hover:text-[var(--wax)]">Blog &amp; updates</Link></li>
            <li><Link to="/areas/washington-dc" className="hover:text-[var(--wax)]">Washington, DC</Link></li>
            <li><Link to="/areas/maryland" className="hover:text-[var(--wax)]">Maryland</Link></li>
            <li><Link to="/areas/virginia" className="hover:text-[var(--wax)]">Virginia</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Client portal</h4>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link to="/portal/new" className="hover:text-[var(--wax)]">Submit a document</Link></li>
            <li><Link to="/order-status" className="hover:text-[var(--wax)]">Where is my order?</Link></li>
            <li><Link to="/login" className="hover:text-[var(--wax)]">Track status</Link></li>
            <li><Link to="/login" className="hover:text-[var(--wax)]">My documents</Link></li>
            <li><Link to="/app" className="hover:text-[var(--wax)]">Get the app</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Contact</h4>
          <ul className="mt-3 space-y-2 text-sm text-[var(--slate)]">
            <li><a href="mailto:info@truedocpros.com" className="hover:text-[var(--wax)]">info@truedocpros.com</a></li>
            <li><Link to="/contact" className="hover:text-[var(--wax)]">Contact form</Link></li>
            <li><Link to="/about" className="hover:text-[var(--wax)]">About us</Link></li>
            <li><Link to="/privacy" className="hover:text-[var(--wax)]">Privacy policy</Link></li>
            <li><Link to="/terms" className="hover:text-[var(--wax)]">Terms of service</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-[var(--line)] px-6 py-5 text-center text-xs text-[var(--slate)] font-mono">
        © {new Date().getFullYear()} True Doc Pros. Documents remain accessible in your portal for 30 days after completion.
      </div>
    </footer>
  )
}
