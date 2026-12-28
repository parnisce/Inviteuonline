// The "About EverAfter" facts, as plain data. The About page, the static HTML for crawlers and the AI files
// (llms.txt, llms-full.txt) all read this, so people, search engines and AI tools get the same answers.
// Only state things that are true of the product; no invented history, awards or numbers.

export const aboutLead = (site) =>
  `EverAfter is an all-in-one wedding planning platform${site.company && site.company !== 'EverAfter' ? ` operated by ${site.company}` : ''}. It helps couples organize their wedding, manage guests, create a digital invitation, collect RSVPs online and coordinate the wedding day with QR check-in.`

export const aboutSections = (site) => [
  { h: 'Who EverAfter is for', p: ['Engaged couples who want one calm place for their planning instead of separate spreadsheets, chats and notes. A couple can invite a partner, and on supported plans family, a wedding coordinator or check-in staff, each with their own login.', 'Guests use the invitation link or QR code to view the invitation and reply. They do not need an account or an app.'] },
  { h: 'What you can do with EverAfter', ul: [
    'Wedding checklist with categories, deadlines, priorities, assignments, progress tracking and a calendar view.',
    'Budget with estimated and actual costs, vendor payments, payment deadlines, receipts and charts.',
    'Guest list with family groups, the bride\u2019s and groom\u2019s sides, plus-ones, meal preferences, dietary needs, and CSV import and export.',
    'Digital wedding invitation built from a template or a custom card designer, with photos, a hero background, music, venue maps, schedule, dress code and color palette, entourage, gift information, a photo gallery and a countdown.',
    'Online RSVP with a reply-by date, companions, meal choices, custom questions and messages from guests.',
    'QR codes: a public QR code for the invitation, individual QR passes for confirmed guests, and a mobile check-in scanner for the wedding day.',
    'Seating planner with tables, capacities and drag-and-drop guest assignment.',
    'Vendor tracking with contact details, quotations, contracts, booking status, payments and outstanding balances.',
    'Wedding-day timeline that can be shared with a coordinator.',
    'Memories: a digital guestbook and guest photo sharing.',
  ], p: ['Which features are available depends on the plan. Current plans and prices are on the pricing page.'] },
  { h: 'Your data and your guests\u2019 data', p: ['Each couple\u2019s wedding workspace is kept separate from every other couple\u2019s by access rules in the database. Your wedding data is not deleted when a subscription ends or is cancelled, and you can export your guest list. You can ask us to delete your account and data at any time.', 'Terms are at /terms and the Privacy Policy is at /privacy.'] },
  { h: 'Contact', p: [site.contactEmail ? `Email ${site.contactEmail}.` : 'Use the contact details shown on this website.'] },
]
