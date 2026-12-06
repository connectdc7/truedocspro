// Single source of truth for public pricing shown on the guide, pricing and
// country pages. Keep in sync with NewOrder.jsx and create-checkout-session.
export const SERVICE_PRICING = {
  notary: { label: 'Notary', price: 25, expedite: 15, standard: '2–3 business days', expedited: 'At least 1 business day' },
  apostille: { label: 'Apostille', price: 85, expedite: 40, standard: '3–7 business days', expedited: '1–2 business days' },
  embassy: { label: 'Embassy legalization', price: 150, expedite: 75, standard: '4–6 weeks', expedited: '2–4 weeks' },
}

export const usd = (n) => `$${Number(n).toFixed(2).replace(/\.00$/, '')}`

export function slugify(name) {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}
