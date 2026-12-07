// Local landing pages for the courier service: /courier/:slug
// Written per location so each page has its own useful content (not a template swap).
export const COURIER_AREAS = [
  {
    slug: 'washington-dc',
    name: 'Washington, DC',
    short: 'DC',
    state: 'District of Columbia',
    kind: 'region',
    h1: 'Same-Day Document Courier in Washington, DC',
    description:
      'Same-day courier in Washington, DC for documents, legal papers and small packages. Instant price by distance, pay online, track every handoff. Embassy, State Department and law firm runs.',
    intro:
      'From K Street offices to Embassy Row, DC runs on paper that has to arrive today. Our courier picks up documents and small packages anywhere in the District and delivers them to a client, a law firm, a government office or an embassy, with a timestamp and a signature or photo at every handoff.',
    uses: [
      'Notarized documents going to the Office of the Secretary of the District of Columbia',
      'Apostilled or authenticated papers going to the U.S. Department of State',
      'Documents delivered to embassies and consulates for legalization',
      'Contracts, filings and originals between law firms, agencies and clients',
      'Time-sensitive packages that cannot wait for standard shipping',
    ],
    places: ['Downtown', 'Dupont Circle', 'Georgetown', 'Capitol Hill', 'Foggy Bottom', 'Embassy Row', 'Navy Yard', 'Cleveland Park'],
    nearby: ['arlington', 'alexandria', 'bethesda', 'silver-spring'],
  },
  {
    slug: 'maryland',
    name: 'Maryland',
    short: 'Maryland',
    state: 'Maryland',
    kind: 'region',
    h1: 'Document & Package Courier in Maryland',
    description:
      'Courier service in Maryland: Montgomery County, Prince George’s County and the DC suburbs. Pickup and delivery of documents and small packages, instant price, online payment and tracking.',
    intro:
      'We pick up and deliver documents and small packages across Montgomery and Prince George’s counties and the Maryland side of the DC region, to homes, offices, courthouses and the next leg of a document’s journey. Get an exact price in seconds and follow your delivery step by step.',
    uses: [
      'Documents headed to the Maryland Secretary of State for apostille or authentication',
      'Originals between Maryland offices, courthouses, clinics and clients',
      'Pickups from Maryland homes and drop-offs in DC or Northern Virginia',
      'Signed forms and closing documents that need to arrive the same day',
      'Packages for embassies and the State Department after notarization',
    ],
    places: ['Bethesda', 'Silver Spring', 'Rockville', 'Gaithersburg', 'Takoma Park', 'College Park', 'Bowie', 'Aspen Hill'],
    nearby: ['bethesda', 'silver-spring', 'rockville', 'washington-dc'],
  },
  {
    slug: 'virginia',
    name: 'Northern Virginia',
    short: 'Virginia',
    state: 'Virginia',
    kind: 'region',
    h1: 'Same-Day Courier in Northern Virginia',
    description:
      'Courier in Northern Virginia: Arlington, Alexandria, Fairfax, Tysons and Reston. Documents and small packages picked up and delivered, with an instant price, online payment and tracking.',
    intro:
      'Northern Virginia sits minutes from the District but a long way from the offices that stamp and legalize your paperwork. Our courier handles those trips: pickup at your home or office in Arlington, Alexandria, Fairfax and beyond, delivery wherever the document has to go next.',
    uses: [
      'Documents going to the Secretary of the Commonwealth or the DC authentication office',
      'Contracts and originals between Northern Virginia firms and DC clients',
      'Paperwork for embassies and the U.S. Department of State',
      'Personal documents picked up from a home or office and delivered across the river',
      'Small packages that need a signature and proof of delivery',
    ],
    places: ['Arlington', 'Alexandria', 'Fairfax', 'Tysons', 'McLean', 'Falls Church', 'Reston', 'Springfield'],
    nearby: ['arlington', 'alexandria', 'fairfax', 'washington-dc'],
  },
  {
    slug: 'bethesda',
    name: 'Bethesda, MD',
    short: 'Bethesda',
    state: 'Maryland',
    kind: 'city',
    h1: 'Courier Service in Bethesda, MD',
    description:
      'Courier in Bethesda, Maryland: pickup and delivery of documents and small packages to DC, Rockville, Silver Spring and Northern Virginia. Instant price, online payment, step-by-step tracking.',
    intro:
      'Bethesda is minutes from downtown DC, and our courier makes that short drive for you. We pick up from Bethesda offices, medical practices, law firms and homes and deliver to DC embassies, government offices or anywhere else in the region.',
    uses: [
      'Signed documents from Bethesda offices headed to DC authentication and embassy stops',
      'Originals between Bethesda law, medical and financial offices and their clients',
      'Notarized paperwork from your home to the Maryland Secretary of State process',
      'Same-day deliveries into Washington, DC',
    ],
    places: ['Downtown Bethesda', 'Woodmont Triangle', 'Chevy Chase', 'Friendship Heights', 'Glen Echo', 'Potomac'],
    nearby: ['rockville', 'silver-spring', 'washington-dc'],
  },
  {
    slug: 'silver-spring',
    name: 'Silver Spring, MD',
    short: 'Silver Spring',
    state: 'Maryland',
    kind: 'city',
    h1: 'Courier Service in Silver Spring, MD',
    description:
      'Courier in Silver Spring, Maryland: documents and small packages picked up and delivered to DC, Bethesda, Rockville and Virginia. Instant price, pay online, track every step.',
    intro:
      'Silver Spring sits on the DC line, which makes same-day runs into the District realistic. We collect documents and packages from Silver Spring homes and offices and deliver them to law firms, embassies, agencies and clients across the region.',
    uses: [
      'Documents from Silver Spring heading to embassies and consulates in DC',
      'Paperwork between downtown Silver Spring offices and clients across the region',
      'Pickups from Takoma Park, Wheaton and Langley Park addresses',
      'Time-sensitive originals that need a signature on delivery',
    ],
    places: ['Downtown Silver Spring', 'Takoma Park', 'Wheaton', 'Langley Park', 'Four Corners', 'Kensington'],
    nearby: ['bethesda', 'rockville', 'washington-dc'],
  },
  {
    slug: 'rockville',
    name: 'Rockville, MD',
    short: 'Rockville',
    state: 'Maryland',
    kind: 'city',
    h1: 'Courier Service in Rockville, MD',
    description:
      'Courier in Rockville, Maryland: pickup and delivery of documents and small packages to the courthouse, DC, Bethesda and Virginia. Instant price, online payment and tracking.',
    intro:
      'Rockville is the Montgomery County seat, with courts, county offices and a busy business corridor. We move documents and small packages between Rockville and the rest of the region, including DC offices, embassies and the next step in a legalization.',
    uses: [
      'Filings and originals between Rockville offices, law firms and the courthouse area',
      'Documents going from Rockville to DC for authentication and embassy legalization',
      'Packages between Rockville, Gaithersburg and Bethesda offices',
      'Same-day delivery of signed paperwork',
    ],
    places: ['Town Center', 'Twinbrook', 'King Farm', 'Gaithersburg', 'Potomac', 'North Bethesda'],
    nearby: ['bethesda', 'silver-spring', 'washington-dc'],
  },
  {
    slug: 'arlington',
    name: 'Arlington, VA',
    short: 'Arlington',
    state: 'Virginia',
    kind: 'city',
    h1: 'Courier Service in Arlington, VA',
    description:
      'Courier in Arlington, Virginia: Rosslyn, Court House, Crystal City and Ballston to DC and beyond. Documents and small packages, instant price, online payment, step-by-step tracking.',
    intro:
      'Arlington is a few minutes from downtown DC, and plenty of paperwork crosses the Potomac every day. We pick up at Arlington offices and homes and deliver to DC agencies, embassies and law firms, or the other way around.',
    uses: [
      'Documents from Rosslyn, Court House, Crystal City and Ballston offices into DC',
      'Paperwork for the U.S. Department of State and embassy legalization',
      'Contracts and originals between Arlington contractors, firms and clients',
      'Pickups from Arlington homes delivered to Maryland or Richmond-bound legs',
    ],
    places: ['Rosslyn', 'Court House', 'Clarendon', 'Ballston', 'Crystal City', 'Pentagon City', 'Shirlington'],
    nearby: ['alexandria', 'fairfax', 'washington-dc'],
  },
  {
    slug: 'alexandria',
    name: 'Alexandria, VA',
    short: 'Alexandria',
    state: 'Virginia',
    kind: 'city',
    h1: 'Courier Service in Alexandria, VA',
    description:
      'Courier in Alexandria, Virginia: Old Town, Del Ray and Eisenhower to DC, Maryland and Northern Virginia. Documents and small packages, instant price, online payment and tracking.',
    intro:
      'Whether the paperwork starts in Old Town, Del Ray or near Eisenhower Avenue, we pick it up and get it where it has to go: a DC authentication office, an embassy, a law firm or a client across the river.',
    uses: [
      'Documents from Alexandria offices and homes delivered into DC',
      'Originals between Old Town firms, agencies and clients',
      'Paperwork headed to the U.S. Department of State or an embassy',
      'Small packages that need a signature and proof of delivery',
    ],
    places: ['Old Town', 'Del Ray', 'Carlyle', 'Eisenhower Avenue', 'Landmark', 'Potomac Yard'],
    nearby: ['arlington', 'fairfax', 'washington-dc'],
  },
  {
    slug: 'fairfax',
    name: 'Fairfax, VA',
    short: 'Fairfax',
    state: 'Virginia',
    kind: 'city',
    h1: 'Courier Service in Fairfax, VA',
    description:
      'Courier in Fairfax, Virginia: City of Fairfax, Tysons, Reston and the courthouse area to DC and Maryland. Documents and small packages, instant price, online payment and tracking.',
    intro:
      'Fairfax is the seat of the county courts and a large business hub. We pick up documents and small packages from Fairfax, Tysons, Reston and nearby addresses and deliver across Northern Virginia, DC and Maryland.',
    uses: [
      'Filings and originals between Fairfax offices, law firms and the courthouse area',
      'Documents from Tysons and Reston offices into DC for authentication and embassy stops',
      'Paperwork going to the Secretary of the Commonwealth leg of a document’s journey',
      'Same-day delivery of signed paperwork',
    ],
    places: ['City of Fairfax', 'Tysons', 'Reston', 'McLean', 'Vienna', 'Falls Church', 'Springfield'],
    nearby: ['arlington', 'alexandria', 'washington-dc'],
  },
]

// Update this if the minimum fee in the courier rate card changes (currently $30.00).
export const COURIER_FROM_PRICE = '$30'

export const courierAreaBySlug = (slug) => COURIER_AREAS.find((a) => a.slug === slug)

export const COURIER_FAQ = (a) => [
  [
    `How much does a courier cost in ${a.name}?`,
    `Courier trips start at ${COURIER_FROM_PRICE}. The price is based on the driving distance between the pickup and drop-off addresses. Enter both addresses and you see the exact price in seconds, before you pay. A rush option is available for priority pickup.`,
  ],
  [
    `Do you offer same-day courier in ${a.name}?`,
    `Yes, when you book in time. Choose a pickup date and time window while you get your quote, and same-day windows are shown when they are still available.`,
  ],
  [
    `Where can you deliver from ${a.name}?`,
    `Anywhere in Washington, DC, Maryland and Northern Virginia, including law firms, government offices, courthouses, the U.S. Department of State and embassies. Farther trips can be arranged through our contact form.`,
  ],
  [
    'How do I know my package arrived?',
    'You get a private tracking link and email updates when the courier is assigned, on the way, has picked up the package, and delivers it. Each handoff is logged with a timestamp, and delivery includes a signature or photo.',
  ],
  [
    'Do I need a notary service to use the courier?',
    'No. The courier works on its own for any documents or small packages. If you also need notarization, an apostille or embassy legalization, we can handle that too.',
  ],
]
