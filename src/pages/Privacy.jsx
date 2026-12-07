import LegalPage from '../components/LegalPage'

export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy" path="/privacy" updated="December 6, 2026">
      <p>
        True Doc Pros (“we”, “us”) provides notary, online notary, apostille, embassy legalization and local courier services. This policy
        explains what information we collect, how we use it, and the choices you have.
      </p>

      <h2>Information we collect</h2>
      <ul>
        <li><strong>Account details:</strong> your name, email, phone number and password (stored securely, never in plain text).</li>
        <li><strong>Documents you submit:</strong> the files you upload or mail to us, and details such as destination country and document type.</li>
        <li><strong>Courier requests:</strong> pickup and drop-off addresses, contact details and a description of the item.</li>
        <li><strong>Payment information:</strong> handled by Stripe. We receive confirmation and the last digits of a card, but never the full card number.</li>
        <li><strong>Messages:</strong> anything you send through our contact form or order messages.</li>
        <li><strong>Technical data:</strong> basic logs such as IP address and browser type, used for security and to keep the site working.</li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To perform the services you request and keep you updated on their status.</li>
        <li>To process payments and prevent fraud and abuse.</li>
        <li>To send service emails (and, if you subscribe, our blog updates — you can unsubscribe any time).</li>
        <li>To maintain security, including two-step verification and bot protection.</li>
      </ul>

      <h2>Who we share it with</h2>
      <p>We do not sell your information. We share it only with providers that help us run the service:</p>
      <ul>
        <li>Supabase (database, authentication and file storage)</li>
        <li>Stripe (payments)</li>
        <li>Resend (email delivery)</li>
        <li>Cloudflare Turnstile (bot protection)</li>
        <li>Vercel (website hosting)</li>
        <li>OpenStreetMap services (address lookup and distance for courier quotes)</li>
      </ul>
      <p>
        We also share document details with the government offices, embassies and couriers needed to complete your order.
        We may disclose information if required by law.
      </p>

      <h2>How long we keep it</h2>
      <p>
        Completed documents remain accessible in your portal for 30 days after completion. We keep order, payment and
        courier records as long as needed for our business and legal obligations. You can ask us to delete your account
        and data, subject to those obligations.
      </p>

      <h2>Security</h2>
      <p>
        Documents are stored privately and are accessible only to you and authorized staff. Our team’s accounts require
        two-step verification. No system is perfectly secure, but we work to protect your information and will notify you
        of a breach as required by law.
      </p>

      <h2>Your choices</h2>
      <ul>
        <li>Access or correct your details in Account settings.</li>
        <li>Ask us to delete your data or close your account.</li>
        <li>Turn off courier tracking emails on your tracking page.</li>
      </ul>

      <h2>Contact</h2>
      <p>Questions about privacy: <a href="mailto:info@truedocpros.com">info@truedocpros.com</a>.</p>
    </LegalPage>
  )
}
