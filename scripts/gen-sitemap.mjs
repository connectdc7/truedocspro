// Regenerates public/sitemap.xml (static pages + one page per country).
// Runs automatically before every build.
import { writeFileSync } from 'node:fs'
import { EMBASSY_COUNTRIES } from '../src/lib/countries.js'
import { slugify } from '../src/lib/pricing.js'
import { COURIER_AREAS } from '../src/lib/courierAreas.js'
import { RON_AREAS, LEGAL_AREAS } from '../src/lib/serviceAreas.js'

const base = 'https://truedocpros.com'
const pages = [
  ['/', 'weekly', '1.0'], ['/services', 'monthly', '0.9'], ['/guide', 'monthly', '0.9'],
  ['/pricing', 'monthly', '0.8'], ['/courier-service', 'monthly', '0.8'], ['/online-notary', 'monthly', '0.8'],
  ['/areas/washington-dc', 'monthly', '0.8'], ['/areas/maryland', 'monthly', '0.8'], ['/areas/virginia', 'monthly', '0.8'], ['/countries', 'monthly', '0.8'],
  ['/blog', 'weekly', '0.8'], ['/how-it-works', 'monthly', '0.7'], ['/about', 'monthly', '0.6'],
  ['/contact', 'monthly', '0.6'], ['/app', 'monthly', '0.5'], ['/signup', 'monthly', '0.6'],
  ['/privacy', 'yearly', '0.3'], ['/terms', 'yearly', '0.3'],
  ...COURIER_AREAS.map((a) => [`/courier/${a.slug}`, 'monthly', a.kind === 'region' ? '0.8' : '0.7']),
  ...RON_AREAS.map((a) => [`/online-notary/${a.slug}`, 'monthly', '0.7']),
  ...LEGAL_AREAS.map((a) => [`/embassy-legalization/${a.slug}`, 'monthly', '0.7']),
  ...EMBASSY_COUNTRIES.map((c) => [`/countries/${slugify(c)}`, 'monthly', '0.6']),
]
const xml =
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  pages.map(([p, f, pr]) => `  <url>\n    <loc>${base}${p}</loc>\n    <changefreq>${f}</changefreq>\n    <priority>${pr}</priority>\n  </url>`).join('\n') +
  '\n</urlset>\n'
writeFileSync(new URL('../public/sitemap.xml', import.meta.url), xml)
console.log(`sitemap: ${pages.length} urls`)
