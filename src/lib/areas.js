// Content for the DC / Maryland / Virginia service-area pages (/areas/:slug).
export const AREAS = [
  {
    slug: 'washington-dc',
    short: 'Washington, DC',
    state: 'District of Columbia',
    title: 'Online Notary, Apostille & Courier in Washington, DC',
    description:
      'Online notary, apostille, embassy legalization and same-day courier service in Washington, DC. Submit documents online, track every step, and get certified copies back fast.',
    places: ['Downtown', 'Dupont Circle', 'Georgetown', 'Capitol Hill', 'Foggy Bottom', 'Adams Morgan', 'Cleveland Park', 'Chevy Chase DC', 'Embassy Row', 'Navy Yard'],
    authority: {
      name: 'the Office of the Secretary of the District of Columbia',
      detail:
        'D.C. documents are authenticated and apostilled by the Office of the Secretary of the District of Columbia. Federal documents, such as FBI background checks, go to the U.S. Department of State in Washington. Embassies and consulates for most countries are in the District, so legalization stops are short.',
    },
    blurb:
      'Washington is home to the D.C. authentication office, the U.S. Department of State and most foreign embassies, so a lot of document legalization happens within a few miles of each other. We handle the whole chain for you and bring the paper from stop to stop.',
  },
  {
    slug: 'maryland',
    short: 'Maryland',
    state: 'Maryland',
    title: 'Online Notary, Apostille & Courier in Maryland',
    description:
      'Maryland remote online notarization, apostille and embassy legalization with local courier pickup and delivery. Montgomery County, Prince George’s County, Baltimore and beyond.',
    places: ['Bethesda', 'Silver Spring', 'Rockville', 'Gaithersburg', 'Aspen Hill', 'Takoma Park', 'College Park', 'Bowie', 'Annapolis', 'Baltimore'],
    authority: {
      name: 'the Maryland Secretary of State',
      detail:
        'Maryland documents are apostilled or authenticated by the Maryland Secretary of State in Annapolis. Documents must be properly notarized first, and the notary’s commission must be on file with the state.',
    },
    blurb:
      'Our online notary is commissioned in Maryland, so you can sign by live video from home or the office. For paper documents we pick them up, take them through the Secretary of State and embassy steps, and return them to you.',
  },
  {
    slug: 'virginia',
    short: 'Virginia',
    state: 'Virginia',
    title: 'Online Notary, Apostille & Courier in Virginia',
    description:
      'Apostille, embassy legalization and courier service for Northern Virginia, Arlington, Alexandria, Fairfax and Richmond. We carry documents to the Secretary of the Commonwealth and the embassies.',
    places: ['Arlington', 'Alexandria', 'Fairfax', 'Tysons', 'McLean', 'Falls Church', 'Reston', 'Springfield', 'Woodbridge', 'Richmond'],
    authority: {
      name: 'the Secretary of the Commonwealth of Virginia',
      detail:
        'Virginia documents are authenticated and apostilled by the Office of the Secretary of the Commonwealth in Richmond. After that, documents for non-Hague countries continue to the U.S. Department of State and the destination country’s embassy.',
    },
    blurb:
      'Northern Virginia clients send us documents online or schedule a courier pickup, and we handle the trip to Richmond, Washington and the embassies so you do not have to take a day off work.',
  },
]

export const AREA_FAQ = (a) => [
  [`Do you serve ${a.short}?`, `Yes. You can submit documents online from anywhere, and our courier covers pickups and deliveries in ${a.short} and the surrounding DC, Maryland and Virginia region. Longer trips are available by custom quote.`],
  [`Where are documents from ${a.short} apostilled?`, `${a.authority.detail}`],
  ['How do I get started?', 'Create a free account, upload your notarized document (or request to mail it in), and choose apostille or embassy legalization. If it isn’t notarized yet, book an online notary first. You will see the price up front and can track every step from your portal. For an online notary appointment or a courier pickup, you can book directly without an account.'],
]
