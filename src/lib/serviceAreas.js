// Location landing pages for the online notary (/online-notary/:slug) and
// embassy legalization (/embassy-legalization/:slug).
const REGIONS = [
  { slug: 'washington-dc', name: 'Washington, DC', short: 'DC', kind: 'region' },
  { slug: 'maryland', name: 'Maryland', short: 'Maryland', kind: 'region' },
  { slug: 'virginia', name: 'Virginia', short: 'Virginia', kind: 'region' },
]
const CITIES = [
  { slug: 'bethesda', name: 'Bethesda, MD', short: 'Bethesda', state: 'MD', kind: 'city' },
  { slug: 'silver-spring', name: 'Silver Spring, MD', short: 'Silver Spring', state: 'MD', kind: 'city' },
  { slug: 'rockville', name: 'Rockville, MD', short: 'Rockville', state: 'MD', kind: 'city' },
  { slug: 'arlington', name: 'Arlington, VA', short: 'Arlington', state: 'VA', kind: 'city' },
  { slug: 'alexandria', name: 'Alexandria, VA', short: 'Alexandria', state: 'VA', kind: 'city' },
  { slug: 'fairfax', name: 'Fairfax, VA', short: 'Fairfax', state: 'VA', kind: 'city' },
]

export const RON_AREAS = [
  {
    ...REGIONS[0],
    h1: 'Online Notary in Washington, DC — Notarize by Live Video',
    description:
      'Notarize documents online from anywhere in Washington, DC. Book a time, verify your ID and sign over live video with a commissioned Maryland remote online notary. Pay online.',
    intro:
      'Skip the trip across town. Book a time, join a secure video session from your phone or computer, verify your identity and sign in front of a commissioned notary. Your notarized document is ready the same session.',
    uses: ['Powers of attorney and affidavits', 'Business and real estate paperwork', 'Documents that must be notarized before an apostille or legalization', 'Signers who are traveling, homebound or short on time'],
  },
  {
    ...REGIONS[1],
    h1: 'Online Notary in Maryland — Remote Notarization by a Maryland Notary',
    description:
      'Online notary in Maryland: sign by live video with a Maryland-commissioned remote online notary. Choose a time, pay online, and get your document notarized without leaving home.',
    intro:
      'Our online notary is commissioned in Maryland, so Maryland signers can notarize by live video with identity verification and an electronic notarial record. Pick a time slot, pay online and join from anywhere.',
    uses: ['Maryland documents that need an acknowledgment or jurat', 'Paperwork headed to the Maryland Secretary of State for apostille', 'Family, estate and business documents', 'Signers who cannot get to a notary during business hours'],
  },
  {
    ...REGIONS[2],
    h1: 'Online Notary in Virginia — Notarize by Live Video',
    description:
      'Notarize documents online from Virginia. Book a time, verify your ID and sign over live video with a commissioned Maryland remote online notary. Pay online, no trip required.',
    intro:
      'Northern Virginia schedules do not always fit notary hours. Book a video appointment, verify your identity and sign with a commissioned notary from your home or office, then move on with your day.',
    uses: ['Powers of attorney, affidavits and consent forms', 'Documents going on to a state apostille or embassy legalization', 'Business agreements and authorizations', 'Signers with a tight schedule or no nearby notary'],
  },
]

const RON_CITY = {
  bethesda: {
    description: 'Online notary for Bethesda, MD: sign by live video with a commissioned Maryland remote online notary. Book a time, verify your ID and pay online. No trip downtown.',
    intro: 'Between Bethesda offices, medical practices and school pickups, finding a notary during business hours is a chore. Book a video appointment, verify your identity and sign from your desk or your kitchen table.',
    uses: ['Documents signed between meetings at a Bethesda office', 'Powers of attorney and healthcare directives', 'Paperwork that must be notarized before an apostille', 'Signers who are traveling but need a document notarized'],
  },
  'silver-spring': {
    description: 'Online notary for Silver Spring, MD: notarize by live video with a commissioned Maryland remote online notary. Book a time slot, verify your ID and pay online.',
    intro: 'Notarize without leaving Silver Spring. Pick a time that fits your day, join a secure video session from your phone or computer and sign in front of a commissioned notary.',
    uses: ['Affidavits and consent forms', 'Immigration and school paperwork that needs a notary', 'Small business agreements and authorizations', 'Documents headed on to a state apostille'],
  },
  rockville: {
    description: 'Online notary for Rockville, MD: sign by live video with a commissioned Maryland remote online notary. Choose a time, pay online and finish in one session.',
    intro: 'Rockville offices and homes can notarize by video in a single appointment. Verify your identity, sign in front of a commissioned Maryland notary and receive your notarized document in the same session.',
    uses: ['Real estate, estate and family documents', 'Business paperwork from Rockville and Gaithersburg offices', 'Signatures needed outside normal notary hours', 'Documents that continue to the Maryland Secretary of State'],
  },
  arlington: {
    description: 'Online notary for Arlington, VA: notarize documents by live video with a commissioned Maryland remote online notary. Book a time, verify your ID and pay online.',
    intro: 'Arlington schedules are tight. Book a video appointment, verify your identity and sign with a commissioned notary from your home or office, without crossing the river for a stamp.',
    uses: ['Contractor and business authorizations', 'Powers of attorney and affidavits', 'Documents going to an apostille or embassy legalization', 'Signers with security-cleared or shift schedules who cannot visit a notary in business hours'],
  },
  alexandria: {
    description: 'Online notary for Alexandria, VA: notarize by live video with a commissioned Maryland remote online notary. Choose a time slot, verify your ID and pay online.',
    intro: 'From Old Town to Del Ray, you can get a document notarized without leaving home. Book a slot, join a secure video session and sign in front of a commissioned notary.',
    uses: ['Family, estate and travel-consent documents', 'Small business agreements and authorizations', 'Paperwork that must be notarized before legalization', 'Signers who prefer not to travel into DC'],
  },
  fairfax: {
    description: 'Online notary for Fairfax, VA: sign by live video with a commissioned Maryland remote online notary. Book a time, verify your ID and pay online.',
    intro: 'Fairfax, Tysons and Reston signers can notarize by video in one appointment. Choose a time, verify your identity and sign in front of a commissioned notary, then move on with your day.',
    uses: ['Powers of attorney, affidavits and consent forms', 'Business paperwork from Tysons and Reston offices', 'Documents going on to the Secretary of the Commonwealth or an embassy', 'Signers with no notary nearby after hours'],
  },
}
RON_AREAS.push(...CITIES.map((c) => ({ ...c, h1: `Online Notary in ${c.name} — Notarize by Live Video`, ...RON_CITY[c.slug] })))

export const RON_FAQ = (a) => [
  [`Can I get documents notarized online in ${a.name}?`, `Yes. Book a time, join a secure live video session and sign in front of a commissioned remote online notary. Not every document or receiving party accepts a remote notarization, so check with whoever will receive it.`],
  ['What do I need for the appointment?', 'A valid government-issued photo ID, a device with a camera, microphone and internet, and your document as a PDF or a clear photo. Do not sign ahead of time. You sign during the video session.'],
  ['How much does it cost and how do I pay?', 'You choose a time slot and see the price before you pay. Payment is online by card, and your appointment is confirmed by email.'],
  ['Can the notarization be used for an apostille or embassy legalization?', 'Often yes, but it depends on the document and the destination. Tell us where the document is going and we will confirm the right route before you book.'],
]

export const LEGAL_AREAS = [
  {
    ...REGIONS[0],
    h1: 'Embassy Legalization in Washington, DC',
    description:
      'Full-chain embassy legalization in Washington, DC: notarization, DC authentication, U.S. State Department authentication and embassy or consulate legalization. We handle each stop, with tracking.',
    intro:
      'Washington is the one place where the whole chain sits close together: the DC authentication office, the U.S. Department of State and most foreign embassies. We take your document through each stop and bring it back to you, with a status you can follow online.',
    steps: [
      ['Notarization', 'The document is notarized, in person or online by live video.'],
      ['DC authentication', 'The Office of the Secretary of the District of Columbia authenticates the notary.'],
      ['U.S. State Department', 'The Department of State authenticates the document for use abroad.'],
      ['Embassy or consulate', 'The destination country’s embassy or consulate legalizes it.'],
    ],
  },
  {
    ...REGIONS[1],
    h1: 'Embassy Legalization for Maryland Documents',
    description:
      'Embassy legalization for Maryland documents: notarization, Maryland Secretary of State authentication, U.S. State Department and embassy legalization. We pick up, process and return your paperwork.',
    intro:
      'Maryland documents start with the Maryland Secretary of State in Annapolis, then continue to the U.S. Department of State and the destination country’s embassy in Washington. We handle the whole trip, including courier pickup from your Maryland address.',
    steps: [
      ['Notarization', 'The document is notarized by a Maryland notary, in person or online.'],
      ['Maryland Secretary of State', 'The Secretary of State authenticates the notary’s signature and commission.'],
      ['U.S. State Department', 'The Department of State authenticates the document for use abroad.'],
      ['Embassy or consulate', 'The destination country’s embassy or consulate legalizes it.'],
    ],
  },
  {
    ...REGIONS[2],
    h1: 'Embassy Legalization for Virginia Documents',
    description:
      'Embassy legalization for Virginia documents: notarization, Secretary of the Commonwealth authentication, U.S. State Department and embassy legalization. Courier pickup in Northern Virginia, tracking online.',
    intro:
      'Virginia documents are authenticated by the Secretary of the Commonwealth in Richmond before moving on to the U.S. Department of State and the embassy in Washington. We carry your paperwork through every stop, starting with a pickup from your Northern Virginia address.',
    steps: [
      ['Notarization', 'The document is notarized, in person or online by live video.'],
      ['Secretary of the Commonwealth', 'The Virginia authentication office authenticates the notary.'],
      ['U.S. State Department', 'The Department of State authenticates the document for use abroad.'],
      ['Embassy or consulate', 'The destination country’s embassy or consulate legalizes it.'],
    ],
  },
]

export const LEGAL_FAQ = (a) => [
  [`What is embassy legalization for ${a.name} documents?`, 'For countries that are not part of the Hague Apostille Convention, a document needs a full chain of authentication instead of a single apostille: notarization, state authentication, U.S. State Department authentication, and finally legalization by the destination country’s embassy or consulate.'],
  ['How do I know if I need legalization or an apostille?', 'It depends on the destination country. Use our country finder to see which one you need, the steps, the timeline and an itemized price, before you create an account.'],
  ['How long does legalization take?', 'It varies by country and by each office’s processing time. Embassy legalization often takes several weeks. Your country page shows the typical timeline, and you can track every stage online.'],
  ['Can you pick up my documents?', 'Yes. Our local courier can pick up documents from your address in DC, Maryland or Virginia and carry them between the offices in the chain.'],
]

const LEGAL_STEPS = {
  MD: [
    ['Notarization', 'The document is notarized by a Maryland notary, in person or online.'],
    ['Maryland Secretary of State', 'The Secretary of State authenticates the notary’s signature and commission.'],
    ['U.S. State Department', 'The Department of State authenticates the document for use abroad.'],
    ['Embassy or consulate', 'The destination country’s embassy or consulate legalizes it.'],
  ],
  VA: [
    ['Notarization', 'The document is notarized, in person or online by live video.'],
    ['Secretary of the Commonwealth', 'The Virginia authentication office authenticates the notary.'],
    ['U.S. State Department', 'The Department of State authenticates the document for use abroad.'],
    ['Embassy or consulate', 'The destination country’s embassy or consulate legalizes it.'],
  ],
}
const LEGAL_CITY = {
  bethesda: 'Bethesda is a short drive from the embassies in Washington, but the Maryland authentication step is in Annapolis. We pick up your documents in Bethesda, take them through each office in the chain and bring them back with a status you can follow online.',
  'silver-spring': 'Silver Spring documents follow the Maryland chain: notary, Maryland Secretary of State, U.S. Department of State, then the embassy. We collect your paperwork from your Silver Spring address and carry it from stop to stop.',
  rockville: 'Rockville is the Montgomery County seat, and many documents start here with a notary or a county office. We take them from Rockville through Maryland authentication, the State Department and the embassy, and return them to you.',
  arlington: 'Arlington documents are authenticated in Richmond, then continue to the State Department and the embassy in Washington. We pick up in Arlington and handle the trips, so you do not have to take a day off work.',
  alexandria: 'For Alexandria clients, the chain runs through Richmond for Virginia authentication, then Washington for the State Department and the embassy. We pick up your paperwork in Alexandria and carry it through each stop.',
  fairfax: 'Fairfax, Tysons and Reston documents go to the Secretary of the Commonwealth in Richmond, then to the State Department and the destination embassy in Washington. We handle every stop and keep you updated.',
}
LEGAL_AREAS.push(...CITIES.map((c) => ({
  ...c,
  h1: `Embassy Legalization in ${c.name}`,
  description: `Embassy legalization for ${c.short}, ${c.state} documents: notarization, ${c.state === 'MD' ? 'Maryland Secretary of State' : 'Secretary of the Commonwealth'} authentication, U.S. State Department and embassy legalization. Courier pickup and online tracking.`,
  intro: LEGAL_CITY[c.slug],
  steps: LEGAL_STEPS[c.state],
})))
