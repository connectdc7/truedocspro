// Single source of truth for public pricing shown on the guide, pricing and
// country pages. Keep in sync with NewOrder.jsx and create-checkout-session.
export const SERVICE_PRICING = {
  apostille: { label: 'Apostille', price: 175, extra: 75, expedite: 40, standard: '3–7 business days', expedited: '1–2 business days' },
  embassy: { label: 'Embassy legalization', price: 250, expedite: 75, standard: '4–6 weeks', expedited: '2–4 weeks' },
}

// Online notary (remote notarization by live video). The notary fee is capped at this
// amount in the database (ron_settings.max_notary_fee_cents) so the public price is always accurate.
export const ONLINE_NOTARY = { label: 'Online notary', price: 30, standard: 'Book a time slot', note: 'per notarization' }

// Notarizing a digitally signed document as a true copy (half the online notary fee).
export const NOTARY_COPY = { label: 'Notarized true copy', price: 15, note: 'per document' }

// Service fee for a batch of documents of one service: the first document is `price`,
// each additional document is `extra` when the service has one (otherwise the same price).
// Keep in sync with create-checkout-session.
export const docFee = (sp, index) => (index === 0 ? sp.price : (sp.extra ?? sp.price))
export const baseFee = (sp, qty) => sp.price + (sp.extra ?? sp.price) * Math.max(0, qty - 1)

export const usd = (n) => `$${Number(n).toFixed(2).replace(/\.00$/, '')}`

export function slugify(name) {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}
