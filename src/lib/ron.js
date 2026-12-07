// Helpers for the online notary (RON) feature. Everything is shown in Eastern time.
const TZ = 'America/New_York'

export const usd = (cents) => `$${(Number(cents || 0) / 100).toFixed(2).replace(/\.00$/, '')}`
export const usdExact = (cents) => `$${(Number(cents || 0) / 100).toFixed(2)}`

export const dayKey = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: TZ }) // YYYY-MM-DD
export const fmtDayLong = (iso) =>
  new Date(iso).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: TZ })
export const fmtDayShort = (iso) =>
  new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: TZ })
export const fmtTime = (iso) =>
  new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ })
export const fmtWhen = (iso) => `${fmtDayLong(iso)} at ${fmtTime(iso)} ET`
export const fmtMonth = (iso) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: TZ })

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export const STATUS_TEXT = {
  pending_payment: 'Awaiting payment',
  booked: 'Booked',
  completed: 'Completed',
  no_show: 'No-show',
  cancelled: 'Cancelled',
  expired: 'Expired',
}

// Pulls the three values out of the snippet Proof shows on its "Button" tab:
// <a class="notarize-easy-link" href="https://proof.com" data-api-key="prf_cli_..." data-host="proof.com">Proof</a>
export function parseEasyLink(snippet) {
  const get = (attr) => {
    const m = String(snippet || '').match(new RegExp(`${attr}\\s*=\\s*["']([^"']+)["']`, 'i'))
    return m ? m[1].trim() : ''
  }
  return { href: get('href'), api_key: get('data-api-key'), host: get('data-host') }
}

// A downloadable calendar event for the customer
export function icsDataUrl({ start, minutes = 30, title, description, url }) {
  const pad = (n) => String(n).padStart(2, '0')
  const f = (d) =>
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`
  const s = new Date(start)
  const e = new Date(s.getTime() + minutes * 60000)
  const text = (v) => String(v).replace(/[\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n')
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//True Doc Pros//Online Notary//EN', 'BEGIN:VEVENT',
    `UID:${f(s)}-ron@truedocpros.com`, `DTSTAMP:${f(new Date())}`, `DTSTART:${f(s)}`, `DTEND:${f(e)}`,
    `SUMMARY:${text(title)}`, `DESCRIPTION:${text(description)}`, `URL:${url}`, 'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n')
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`
}
