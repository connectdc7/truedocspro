import LegalPage from '../components/LegalPage'

export default function Terms() {
  return (
    <LegalPage title="Terms of Service" path="/terms" updated="December 6, 2026">
      <p>By creating an account or ordering a service from True Doc Pros (“we”, “us”), you agree to these terms.</p>

      <h2>Our services</h2>
      <p>
        We provide online notarization, apostille and embassy legalization facilitation, and local courier delivery in
        Washington, DC, Maryland and Virginia. We are not a law firm and do not provide legal advice. Government offices and embassies set
        their own requirements, fees and processing times, which can change without notice.
      </p>

      <h2>No guarantee of acceptance</h2>
      <p>
        We make sure each authentication step is completed correctly. The receiving country or agency decides whether to
        accept a document, so we cannot guarantee acceptance, and turnaround times are estimates.
      </p>

      <h2>Your responsibilities</h2>
      <ul>
        <li>Provide accurate information and documents you are entitled to submit.</li>
        <li>Do not submit forged, altered or unlawful documents. We may refuse or stop any order.</li>
        <li>Confirm requirements with the receiving party when unsure.</li>
      </ul>

      <h2>Fees and payment</h2>
      <p>
        Our service fees are shown on the site. Government, embassy and shipping fees are passed through at cost and shown
        before you pay. Payments are processed by Stripe. Once work has begun or fees have been paid to a government
        office or embassy, those amounts are generally non-refundable. If we cannot complete an order, we will refund what
        has not been spent.
      </p>

      <h2>Courier service</h2>
      <p>
        Courier prices are quoted from the pickup and drop-off addresses you provide, so please make sure they are
        correct. We do not carry cash, hazardous, illegal or prohibited items. Each handoff is logged, and we may require a
        signature or photo as proof of delivery. Notes your courier logs may be visible on your tracking page. We are not
        responsible for delays caused by incorrect addresses, unavailable recipients or events outside our control.
      </p>

      <h2>Limitation of liability</h2>
      <p>
        To the fullest extent permitted by law, our liability for any claim related to a service is limited to the fees
        you paid us for that service, and we are not liable for indirect or consequential damages.
      </p>

      <h2>Changes</h2>
      <p>We may update these terms. Continued use of the site after changes means you accept them.</p>

      <h2>Contact</h2>
      <p><a href="mailto:info@truedocpros.com">info@truedocpros.com</a></p>
    </LegalPage>
  )
}
