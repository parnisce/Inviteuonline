import { addMonths, format, nextSaturday, subMonths } from 'date-fns'
import { starterDesign } from '@/lib/customDesign'

const svg = (s) => `data:image/svg+xml;utf8,${encodeURIComponent(s)}`
/** A soft gradient stand-in photo (clearly a sample, never a real couple's picture). */
const photo = (a, b, w = 600, h = 750, label = 'Sample photo') => svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/><circle cx="${w * 0.5}" cy="${h * 0.42}" r="${w * 0.13}" fill="#fff" fill-opacity=".35"/><path d="M${w * 0.22} ${h * 0.82}C${w * 0.26} ${h * 0.6} ${w * 0.74} ${h * 0.6} ${w * 0.78} ${h * 0.82}Z" fill="#fff" fill-opacity=".3"/><text x="${w / 2}" y="${h - 26}" text-anchor="middle" font-family="sans-serif" font-size="${w * 0.04}" fill="#fff" fill-opacity=".8">${label}</text></svg>`)

/** Invitation data for the public template demo pages. Everything here is placeholder content. */
export function sampleInvitation(t, { cover } = {}) {
  const date = nextSaturday(addMonths(new Date(), 5))
  const tones = [[t.accent, t.gold], [t.gold, t.bg], [t.ink, t.accent], [t.accent, t.bg], [t.gold, t.accent], [t.bg, t.ink]]
  return {
    couple_name: 'Olivia & James',
    wedding_date: format(date, 'yyyy-MM-dd'),
    venue: 'Manila Cathedral',
    slug: 'demo',
    template: t.id,
    theme: {},
    rsvp_open: true,
    rsvp_deadline: subMonths(date, 1).toISOString(),
    guestbook: true,
    photos: true,
    meals: true,
    open_party_max: 3,
    questions: [],
    gallery: tones.map(([a, b], i) => photo(a, b, 600, i % 3 === 0 ? 750 : 600)),
    content: {
      tagline: 'Together with their families',
      monogram_text: 'O&J',
      hero_image: t.polaroid || t.arch ? photo(t.accent, t.gold) : '',
      custom_design: t.custom ? starterDesign('classic', { couple: 'Olivia & James', date: format(date, 'yyyy-MM-dd'), venue: 'Manila Cathedral' }, t) : undefined,
      story: 'We met on a rainy Tuesday, sharing one umbrella and a very long walk to the same coffee shop. Five years and a lot of coffee later, James asked the question in that same street.\n\nWe would love to have you beside us as we say yes for good.',
      events: [
        { title: 'Ceremony', venue: 'Manila Cathedral', address: 'Cabildo St, Intramuros, Manila', time: '16:00', date: '', map_url: '', attire: 'Formal · garden tones', note: 'Please arrive 30 minutes early.' },
        { title: 'Reception', venue: 'The Manila Hotel', address: 'One Rizal Park, Manila', time: '18:30', date: '', map_url: '', attire: 'Formal', note: 'Dinner, toasts and dancing under the stars.' },
      ],
      schedule: ['3:30 PM | Guests arrive', '4:00 PM | Ceremony', '5:30 PM | Cocktails and photos', '6:30 PM | Dinner and toasts', '8:30 PM | First dance'],
      dress_code: 'Formal · garden tones',
      palette: [t.accent, t.gold, t.ink],
      entourage: ['Maid of Honor: Sample Name', 'Best Man: Sample Name', 'Flower Girl: Sample Name'],
      gift_info: 'Your presence is the greatest gift. If you wish to give something more, a contribution to our honeymoon fund would be warmly appreciated.',
      faq: [
        { q: 'What time should I arrive?', a: 'Please arrive by 3:30 PM so we can begin the ceremony promptly at 4:00 PM.' },
        { q: 'Is there parking?', a: 'Yes. Valet parking is available at the hotel entrance.' },
        { q: 'Can I bring my children?', a: 'We love your little ones, but this will be an adults-only celebration.' },
      ],
      cover: cover === 'none' ? false : cover === 'envelope' || cover === 'card' ? true : undefined,
      cover_style: cover === 'envelope' || cover === 'card' ? cover : undefined,
    },
  }
}
