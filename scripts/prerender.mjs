// After `vite build`: writes a static HTML file per landing page so search engines
// (and link previews) see the right title, description, canonical, structured data
// and real text without running JavaScript. React replaces the content on load.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { AREAS, AREA_FAQ } from '../src/lib/areas.js'
import { COURIER_AREAS, COURIER_FAQ } from '../src/lib/courierAreas.js'
import { RON_AREAS, RON_FAQ, LEGAL_AREAS, LEGAL_FAQ } from '../src/lib/serviceAreas.js'

const BASE = 'https://truedocpros.com'
const dist = new URL('../dist/', import.meta.url)
if (!existsSync(new URL('index.html', dist))) {
  console.log('prerender: no dist/index.html, skipping')
  process.exit(0)
}
const template = readFileSync(new URL('index.html', dist), 'utf8')
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const jsonSafe = (o) => JSON.stringify(o).replace(/</g, '\\u003c')

const clampDesc = (s) => (s && s.length > 160 ? s.slice(0, 157).replace(/\s+\S*$/, '') + '…' : s)

function render({ path, title, description, h1, intro, bullets = [], faq = [], links = [], ld }) {
  description = clampDesc(description)
  const full = title.length + 18 > 70 ? title : `${title} | True Doc Pros`
  let html = template
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(full)}</title>`)
  html = html.replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${esc(description)}" />`)
  html = html.replace(/<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(full)}" />`)
  html = html.replace(/<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${esc(description)}" />`)
  html = html.replace(/<meta property="og:url"[^>]*>/, `<meta property="og:url" content="${BASE}${path}" />`)
  html = html.replace(/<meta name="twitter:title"[^>]*>/, `<meta name="twitter:title" content="${esc(full)}" />`)
  html = html.replace(/<meta name="twitter:description"[^>]*>/, `<meta name="twitter:description" content="${esc(description)}" />`)
  html = html.replace(/<link rel="canonical"[^>]*>\s*/g, '')
  const extra = `<link rel="canonical" href="${BASE}${path}" />` + (ld ? `<script type="application/ld+json">${jsonSafe(ld)}</script>` : '')
  html = html.replace('</head>', `${extra}</head>`)
  const body =
    `<main><h1>${esc(h1)}</h1><p>${esc(intro)}</p>` +
    (bullets.length ? `<ul>${bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : '') +
    faq.map(([q, a]) => `<h2>${esc(q)}</h2><p>${esc(a)}</p>`).join('') +
    (links.length ? `<nav>${links.map(([t, h]) => `<a href="${h}">${esc(t)}</a>`).join(' · ')}</nav>` : '') +
    `</main>`
  html = html.replace('<div id="root"></div>', `<div id="root">${body}</div>`)
  const dir = new URL(`.${path}/`, dist)
  mkdirSync(dir, { recursive: true })
  writeFileSync(new URL('index.html', dir), html)
}

const faqLd = (faq) => ({ '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) })
const svc = (name, type, description, url, area) => ({
  '@type': 'Service', name, serviceType: type, description, url,
  provider: { '@type': 'ProfessionalService', name: 'True Doc Pros', url: BASE },
  areaServed: area,
})
let n = 0

for (const a of COURIER_AREAS) {
  const faq = COURIER_FAQ(a)
  const path = `/courier/${a.slug}`
  render({
    path, title: a.h1, description: a.description, h1: a.h1, intro: a.intro, bullets: a.uses, faq,
    links: [['Get an instant courier quote', '/courier-service'], ['Online notary', '/online-notary'], ['Services', '/services']],
    ld: { '@context': 'https://schema.org', '@graph': [svc(a.h1, 'Courier service', a.description, BASE + path, { '@type': a.kind === 'city' ? 'City' : 'AdministrativeArea', name: a.name }), faqLd(faq)] },
  })
  n++
}
for (const a of RON_AREAS) {
  const faq = RON_FAQ(a)
  const path = `/online-notary/${a.slug}`
  render({
    path, title: a.h1, description: a.description, h1: a.h1, intro: a.intro, bullets: a.uses, faq,
    links: [['Book an online notary', '/online-notary'], ['Courier service', '/courier-service'], ['Services', '/services']],
    ld: { '@context': 'https://schema.org', '@graph': [svc(a.h1, 'Remote online notarization', a.description, BASE + path, { '@type': a.kind === 'city' ? 'City' : 'AdministrativeArea', name: a.name }), faqLd(faq)] },
  })
  n++
}
for (const a of LEGAL_AREAS) {
  const faq = LEGAL_FAQ(a)
  const path = `/embassy-legalization/${a.slug}`
  render({
    path, title: a.h1, description: a.description, h1: a.h1, intro: a.intro, bullets: a.steps.map(([t, d]) => `${t}: ${d}`), faq,
    links: [['Check your country', '/countries'], ['Courier service', '/courier-service'], ['Services', '/services']],
    ld: { '@context': 'https://schema.org', '@graph': [svc(a.h1, 'Embassy legalization', a.description, BASE + path, { '@type': a.kind === 'city' ? 'City' : 'AdministrativeArea', name: a.name }), faqLd(faq)] },
  })
  n++
}
for (const a of AREAS) {
  const faq = AREA_FAQ(a)
  const path = `/areas/${a.slug}`
  render({
    path, title: a.title, description: a.description, h1: a.title, intro: a.blurb, faq,
    bullets: [`${a.short}: ` + a.places.join(', ')],
    links: [[`Courier in ${a.short}`, `/courier/${a.slug}`], [`Online notary in ${a.short}`, `/online-notary/${a.slug}`], [`Embassy legalization in ${a.short}`, `/embassy-legalization/${a.slug}`]],
    ld: { '@context': 'https://schema.org', '@graph': [faqLd(faq)] },
  })
  n++
}
// Key static pages
const statics = [
  ['/courier-service', 'Document Courier in Washington, DC, Maryland & Virginia', 'Same-day courier for documents and small packages across Washington, DC, Maryland and Virginia. Get an instant quote by distance, pay online, and track your delivery.', 'Same-Day Document Courier in DC, Maryland & Virginia', 'Pickup and delivery of documents and small packages across Washington, DC, Maryland and Northern Virginia. Get an instant price from the pickup and drop-off addresses, pay online, and track every handoff.', COURIER_AREAS.map((a) => [`Courier in ${a.name}`, `/courier/${a.slug}`])],
  ['/online-notary', 'Online Notary — Remote Notarization by a Maryland Notary', 'Get documents notarized online by video from anywhere. Book a time, pay securely, and meet a commissioned Maryland remote online notary.', 'Online Notary — Notarize by Live Video', 'Sign in front of a commissioned Maryland remote online notary over a secure live video session. Pick a time, pay online and join from your phone or computer.', RON_AREAS.map((a) => [`Online notary in ${a.name}`, `/online-notary/${a.slug}`])],
]
for (const [path, title, description, h1, intro, links] of statics) {
  render({ path, title, description, h1, intro, links })
  n++
}
console.log(`prerender: ${n} pages`)
