// After `vite build`: writes a static HTML file per landing page so search engines
// (and link previews) see the right title, description, canonical, structured data
// and real text without running JavaScript. React replaces the content on load.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { AREAS, AREA_FAQ } from '../src/lib/areas.js'
import { COURIER_AREAS, COURIER_FAQ } from '../src/lib/courierAreas.js'
import { EMBASSY_COUNTRIES, HAGUE_COUNTRIES } from '../src/lib/countries.js'
import { SERVICE_PRICING, ONLINE_NOTARY, slugify, usd } from '../src/lib/pricing.js'
import { FAQ } from '../src/lib/faq.js'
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

function render({ path, title, description, h1, intro, bullets = [], faq = [], links = [], ld, body: extraBody = '' }) {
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
    `<main><h1>${esc(h1)}</h1><p>${esc(intro)}</p>` + extraBody +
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

// ---- Country pages: one per destination country (apostille or embassy legalization) ----
const crumbs = (items) => ({ '@type': 'BreadcrumbList', itemListElement: items.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: BASE + url })) })
for (const c of EMBASSY_COUNTRIES) {
  const isHague = HAGUE_COUNTRIES.includes(c)
  const sp = SERVICE_PRICING[isHague ? 'apostille' : 'embassy']
  const path = `/countries/${slugify(c)}`
  const title = isHague ? `Apostille for ${c}` : `Embassy Legalization for ${c}`
  const description = isHague
    ? `${c} accepts apostilles. See the steps, timeline and itemized price to get your U.S. document apostilled for use in ${c}.`
    : `${c} requires full embassy legalization. See the steps, timeline and itemized price to legalize your U.S. document for ${c}.`
  const intro = isHague
    ? `${c} is a member of the Hague Apostille Convention, so your U.S. document needs a single apostille from the issuing state, with no embassy visit.`
    : `${c} is not a member of the Hague Apostille Convention, so your U.S. document needs a chain of authentication ending with ${c}’s embassy or consulate.`
  const faq = [
    [`Does ${c} accept an apostille?`, isHague ? `Yes. ${c} is a member of the Hague Apostille Convention, so a U.S. public document with an apostille from the issuing state is accepted there.` : `No. ${c} is not a member of the Hague Apostille Convention, so U.S. documents need state authentication, U.S. Department of State authentication and then legalization by ${c}’s embassy or consulate.`],
    [`How much does it cost to ${isHague ? 'apostille' : 'legalize'} a document for ${c}?`, `Our service fee is ${usd(sp.price)} per document (${usd(sp.expedite)} more to expedite). Government and shipping fees are passed through at cost and shown before you pay.`],
    [`How long does it take?`, `Typically ${sp.standard}, or ${sp.expedited} expedited. Government offices set their own processing times, so these are estimates.`],
  ]
  render({
    path, title, description, h1: title, intro, faq,
    bullets: [`Service fee: ${usd(sp.price)} per document (expedited +${usd(sp.expedite)})`, `Typical turnaround: ${sp.standard} (${sp.expedited} expedited)`, 'Government and shipping fees are passed through at cost and shown before you pay', 'Track every step online from received to returned'],
    links: [['Requirements by country', '/countries'], ['What does my document need?', '/guide'], ['Pricing and FAQ', '/pricing'], ['Courier service', '/courier-service']],
    ld: { '@context': 'https://schema.org', '@graph': [svc(title, isHague ? 'Apostille' : 'Embassy legalization', description, BASE + path, { '@type': 'Country', name: c }), faqLd(faq), crumbs([['Home', '/'], ['Countries', '/countries'], [c, path]])] },
  })
  n++
}

// ---- Main pages (same titles and descriptions the app sets, so crawlers without JavaScript see real text) ----
const nz = (a) => a.map(([t, h]) => [t, h])
const mainPages = [
  { path: '/', title: 'Apostille, Online Notary & Courier in DC, MD & VA', description: 'Online notary, apostille, embassy legalization and courier service for Washington, DC, Maryland and Virginia. Submit documents securely online and track every step.',
    h1: 'Notarized, certified and delivered, with every step in view.',
    intro: 'True Doc Pros is an online notary, apostille, embassy legalization and local courier service for Washington, DC, Maryland and Virginia. Submit your document securely, follow each step as it happens, and download the finished result from your portal.',
    bullets: [`Online notary: ${usd(ONLINE_NOTARY.price)} per notarization by live video`, `Apostille: from ${usd(SERVICE_PRICING.apostille.price)} per document`, `Embassy legalization: from ${usd(SERVICE_PRICING.embassy.price)} per document`, 'Local courier across DC, Maryland and Virginia with an instant quote by distance', 'Track every order from received to returned'],
    links: [['Services', '/services'], ['Online notary', '/online-notary'], ['Courier service', '/courier-service'], ['Requirements by country', '/countries'], ['Track an order', '/order-status'], ['Pricing and FAQ', '/pricing']] },
  { path: '/services', title: 'Services & Pricing — Apostille, Notary, Courier', description: 'Online notary $30, apostille from $175, embassy legalization from $250, plus local courier across DC, Maryland and Virginia. See pricing and turnaround times.',
    h1: 'Notarize online, authenticate for use abroad, and have it delivered, all in one place.',
    intro: 'Choose the service your document needs. Our fees are fixed per document, and government fees and shipping are passed through at cost and shown before you pay.',
    bullets: [`Online notary: ${usd(ONLINE_NOTARY.price)} per notarization`, `Apostille: ${usd(SERVICE_PRICING.apostille.price)} per document, ${SERVICE_PRICING.apostille.standard}`, `Embassy legalization: ${usd(SERVICE_PRICING.embassy.price)} per document, ${SERVICE_PRICING.embassy.standard}`, 'Courier: priced by distance across DC, Maryland and Virginia'],
    links: [['Pricing and FAQ', '/pricing'], ['What does my document need?', '/guide'], ['Requirements by country', '/countries'], ['Online notary', '/online-notary'], ['Courier service', '/courier-service']] },
  { path: '/pricing', title: 'Pricing & FAQ — Apostille, Legalization, Notary', description: 'Transparent pricing: online notary $30, apostille $175 for the first document and $75 for each additional one, embassy legalization $250 per document, plus government fees at cost. Answers to common questions.',
    h1: 'Clear prices, no surprises.', intro: 'Our service fee is fixed. Government fees and shipping are passed through at cost and shown before you pay.',
    faq: FAQ.map((f) => [f.q, f.a]), ld: { '@context': 'https://schema.org', '@graph': [faqLd(FAQ.map((f) => [f.q, f.a]))] },
    links: [['Services', '/services'], ['What does my document need?', '/guide'], ['Requirements by country', '/countries']] },
  { path: '/how-it-works', title: 'How It Works', description: 'From upload to certified copy: submit your document, track it through notarization or legalization, and download it from your portal for 30 days.',
    h1: 'From upload to certified copy.', intro: 'Submit your document, we notarize, authenticate or legalize it, and you track every step online. The finished document is available to download from your portal for 30 days.',
    bullets: ['Received: we confirm your upload and check it against the requirements for your destination country', 'In process: notarized, authenticated, or sent to the relevant embassy, tracked in real time', 'Ready: your certified document is ready for pickup, mail, or secure download', 'Shipped or returned: on its way to you, or already downloaded from your portal'],
    links: [['Services', '/services'], ['Pricing and FAQ', '/pricing'], ['Submit a document', '/portal/new']] },
  { path: '/guide', title: 'What does my document need? Apostille & Legalization Guide', description: 'Choose the destination country and issuing state to see whether you need an apostille or embassy legalization, the exact steps, and an itemized price.',
    h1: 'What does my document need, and what will it cost?', intro: 'Pick the country where your document will be used and the state that issued it. The guide shows whether you need an apostille or embassy legalization, the steps, and an itemized price.',
    links: [['Requirements by country', '/countries'], ['Pricing and FAQ', '/pricing'], ['Services', '/services']] },
  { path: '/countries', title: 'Apostille & Embassy Legalization by Country', description: 'Find out whether your destination country accepts an apostille or requires embassy legalization, with steps and pricing for each.',
    h1: 'Requirements by country', intro: 'Pick your destination to see the steps, timeline and price.',
    links: EMBASSY_COUNTRIES.map((c) => [`${HAGUE_COUNTRIES.includes(c) ? 'Apostille' : 'Embassy legalization'} for ${c}`, `/countries/${slugify(c)}`]) },
  { path: '/about', title: 'About True Doc Pros', description: 'True Doc Pros is an online notary, apostille, embassy legalization and courier service for DC, Maryland and Virginia, built around transparency and tracking.',
    h1: 'A document service you can actually see working.', intro: 'True Doc Pros handles online notary, apostille, embassy legalization and local courier work for Washington, DC, Maryland and Virginia, with every step visible to you as it happens.',
    links: [['Services', '/services'], ['How it works', '/how-it-works'], ['Contact', '/contact']] },
  { path: '/contact', title: 'Contact', description: 'Questions about notary, online notary, apostille, embassy legalization or courier? Reach True Doc Pros. We usually reply within one business day.',
    h1: 'Questions before you submit?', intro: 'Send us a message and we usually reply within one business day.',
    links: [['Pricing and FAQ', '/pricing'], ['What does my document need?', '/guide']] },
]
for (const pg of mainPages) { render(pg); n++ }

// ---- Blog: posts live in the database, so they are fetched when the site is built ----
function envVar(k) {
  if (process.env[k]) return process.env[k]
  try { const m = readFileSync(new URL('../.env', import.meta.url), 'utf8').match(new RegExp('^' + k + '=(.*)$', 'm')); return m ? m[1].trim() : '' } catch { return '' }
}
const mdHtml = (md) => {
  const inline = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '$1').replace(/\*(.+?)\*/g, '$1').replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|\/[^)\s]*)\)/g, (_, a, u) => `<a href="${u}">${a}</a>`)
  const out = []; let list = false
  for (const raw of String(md || '').split(/\r?\n/)) {
    const l = raw.trim()
    if (/^[-*]\s+/.test(l)) { if (!list) { out.push('<ul>'); list = true } out.push(`<li>${inline(l.replace(/^[-*]\s+/, ''))}</li>`); continue }
    if (list) { out.push('</ul>'); list = false }
    if (!l) continue
    const h = l.match(/^(#{1,6})\s+(.*)$/)
    out.push(h ? `<h2>${inline(h[2])}</h2>` : `<p>${inline(l)}</p>`)
  }
  if (list) out.push('</ul>')
  return out.join('')
}
let posts = []
const sbUrl = envVar('VITE_SUPABASE_URL'), sbKey = envVar('VITE_SUPABASE_ANON_KEY')
if (sbUrl && sbKey && !/example\.supabase\.co/.test(sbUrl)) {
  try {
    const r = await fetch(`${sbUrl}/rest/v1/posts?select=slug,title,excerpt,author,created_at,content&published=eq.true&order=created_at.desc`, { headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` }, signal: AbortSignal.timeout(20000) })
    if (r.ok) posts = (await r.json()).filter((p) => /^[a-z0-9_-]+$/i.test(p.slug || ''))
    else console.log('prerender: blog fetch failed', r.status)
  } catch (e) { console.log('prerender: blog fetch skipped', String(e)) }
} else console.log('prerender: no Supabase settings for the blog, skipping posts')
if (posts.length) {
  render({
    path: '/blog', title: 'Blog', description: 'Guides and updates on notary, apostille, and embassy legalization: Hague Convention changes, processing times, and document requirements.',
    h1: 'Notary, apostille and immigration news', intro: 'Guides and updates on notary, apostille and embassy legalization.',
    links: posts.map((p) => [p.title, `/blog/${p.slug}`]),
  })
  n++
  for (const p of posts) {
    const path = `/blog/${p.slug}`
    const desc = p.excerpt || String(p.content || '').replace(/[#*_>\[\]()`-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160)
    render({
      path, title: p.title, description: desc, h1: p.title, intro: desc, body: mdHtml(p.content),
      links: [['All posts', '/blog'], ['Services', '/services'], ['Requirements by country', '/countries']],
      ld: { '@context': 'https://schema.org', '@graph': [{ '@type': 'BlogPosting', headline: p.title, description: desc, datePublished: p.created_at, author: { '@type': 'Person', name: p.author || 'True Doc Pros' }, publisher: { '@type': 'Organization', name: 'True Doc Pros', url: BASE }, mainEntityOfPage: BASE + path, url: BASE + path }, crumbs([['Home', '/'], ['Blog', '/blog'], [p.title, path]])] },
    })
    n++
  }
}

// ---- Sitemap: drop the sign-up page, add the blog posts with their dates ----
try {
  const smUrl = new URL('sitemap.xml', dist)
  let sm = readFileSync(smUrl, 'utf8')
  sm = sm.replace(/\s*<url>\s*<loc>https:\/\/truedocpros\.com\/signup<\/loc>[\s\S]*?<\/url>/, '')
  if (posts.length) {
    const add = posts.map((p) => `  <url>\n    <loc>${BASE}/blog/${p.slug}</loc>\n    <lastmod>${String(p.created_at).slice(0, 10)}</lastmod>\n    <changefreq>yearly</changefreq>\n    <priority>0.6</priority>\n  </url>\n`).join('')
    sm = sm.replace('</urlset>', add + '</urlset>')
  }
  writeFileSync(smUrl, sm)
} catch (e) { console.log('prerender: sitemap not updated', String(e)) }

console.log(`prerender: ${n} pages`)
