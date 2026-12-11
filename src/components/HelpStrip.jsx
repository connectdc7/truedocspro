import { Link } from 'react-router-dom'

// Small "need help?" line shown at the bottom of client pages.
export default function HelpStrip({ text = 'Questions about your document?' }) {
  return (
    <div className="mx-auto max-w-6xl px-6 pb-10">
      <p className="border-t border-[var(--line)] pt-4 text-sm text-[var(--slate)]">
        {text}{' '}
        <Link to="/contact" className="text-[var(--wax)] hover:underline">Contact us</Link>
        {' '}or see{' '}
        <Link to="/pricing" className="text-[var(--wax)] hover:underline">pricing and FAQ</Link>.
      </p>
    </div>
  )
}
