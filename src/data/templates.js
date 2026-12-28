// Invitation styles. `accent` colors buttons/emphasis, `gold` colors frames, ornaments and the ampersand.
// names: how the couple's names are set. frame/emblem/btn: structure of the title block (see TemplateArt).
// art: which artwork family to draw (colour variants share their family's art). cover: false | true (card) | 'envelope'.
// style / colour / season / badge are the gallery filters and labels; featured: shown on the homepage.
const family = (base, variants) => [base, ...variants.map((v) => ({ ...base, ...v, art: base.art ?? base.id, variantOf: base.id, featured: false, badge: v.badge ?? null }))]

export const TEMPLATES = [
  { id: 'custom', name: 'Custom Design', blurb: 'Design it yourself: place your own text, photos and shapes on a blank card.', bg: '#F6F1E9', ink: '#2B2B2B', accent: '#9B7B4B', gold: '#B8976B', font: 'serif', names: 'serif', frame: null, emblem: null, btn: 'solid', custom: true, cover: false, style: 'Custom', colour: 'Cream', season: 'Spring', badge: 'New', featured: false },
  ...family(
    { id: 'green', name: 'Forest Banner', blurb: 'Ivory paper, deep-green section banners, maps and a timeline.', bg: '#FFF7EB', ink: '#1F3A25', accent: '#1F3A25', gold: '#B8976B', font: 'serif', names: 'serif', frame: 'double', emblem: 'monogram', btn: 'solid', banner: true, style: 'Classic and Elegant', colour: 'Green', season: 'Spring', badge: 'Most loved', featured: true },
    [
      { id: 'green-burgundy', name: 'Banner - Burgundy', blurb: 'The banner layout in deep burgundy on warm blush paper.', bg: '#FBF1EC', ink: '#4A1823', accent: '#6B1F2E', colour: 'Burgundy', season: 'Fall' },
      { id: 'green-navy', name: 'Banner - Navy', blurb: 'The banner layout in navy on cool ivory.', bg: '#F3F5F9', ink: '#172640', accent: '#1F3A63', colour: 'Blue', season: 'Winter' },
    ],
  ),
  ...family(
    { id: 'brown', name: 'Minimalism - Brown', blurb: 'Warm earthy tones, dried flowers and a taped polaroid.', bg: '#F1E6D8', ink: '#6B5648', accent: '#7A6558', gold: '#B8976B', font: 'serif', names: 'italic', frame: null, emblem: 'heart', btn: 'solid', polaroid: true, cover: true, style: 'Simple and Minimalist', colour: 'Brown', season: 'Fall', badge: 'Most loved', featured: true },
    [
      { id: 'brown-red', name: 'Minimalism - Dark Red', blurb: 'Dried flowers and a polaroid, with a deep wine schedule card and peonies.', bg: '#F4E6E2', ink: '#5A1F28', accent: '#7A2634', colour: 'Burgundy', season: 'Winter', badge: 'Hot', scheduleCard: true, bold: true },
      { id: 'brown-blue', name: 'Minimalism - Dark Blue', blurb: 'Dried flowers and a polaroid in quiet navy.', bg: '#E8ECF1', ink: '#1D2B45', accent: '#243B63', colour: 'Blue', season: 'Winter' },
      { id: 'brown-green', name: 'Minimalism - Green', blurb: 'Dried flowers and a polaroid in soft moss.', bg: '#EDEFE2', ink: '#34432F', accent: '#4C6444', colour: 'Green', season: 'Spring' },
    ],
  ),
  ...family(
    { id: 'coastal', name: 'Coastal Vows', blurb: 'Sea-glass waves, a gold sun and an envelope sealed in wax.', bg: '#EAF1F4', ink: '#1B2E4B', accent: '#213A63', gold: '#C5A15B', font: 'calligraphy', names: 'script', frame: null, emblem: null, btn: 'solid', cover: 'envelope', style: 'Beach', colour: 'Blue', season: 'Summer', badge: 'New', featured: true },
    [{ id: 'coastal-teal', name: 'Coastal Vows - Teal', blurb: 'The seaside look in lagoon teal.', bg: '#E9F3F1', ink: '#16403F', accent: '#1F6B68', colour: 'Teal' }],
  ),
  ...family(
    { id: 'boho', name: 'Boho Sunset', blurb: 'Stacked terracotta arches and a low golden sun.', bg: '#F8EDE0', ink: '#5B2E1F', accent: '#B5603C', gold: '#C98A5B', font: 'serif', names: 'italic', frame: null, emblem: null, btn: 'solid', cover: 'envelope', style: 'Bohemian', colour: 'Orange', season: 'Fall', badge: 'New', featured: true },
    [{ id: 'boho-sage', name: 'Boho Sage', blurb: 'The arches in sage and olive.', bg: '#EFF0E4', ink: '#3E4A33', accent: '#7D8F63', gold: '#B89A62', colour: 'Green', season: 'Spring' }],
  ),
  ...family(
    { id: 'sand', name: 'Sand Minimal', blurb: 'A hairline frame, a single olive sprig and lots of calm.', bg: '#F6F1E8', ink: '#3A3328', accent: '#8A7A5C', gold: '#A8946B', font: 'serif', names: 'caps', frame: null, emblem: null, btn: 'outline', cover: 'envelope', style: 'Simple and Minimalist', colour: 'Cream', season: 'Summer', badge: 'New' },
    [{ id: 'sand-noir', name: 'Noir Minimal', blurb: 'The same quiet layout on black with champagne lines.', bg: '#15120F', ink: '#F2ECE0', accent: '#D8C7A0', gold: '#D8C7A0', colour: 'Black', season: 'Winter', btn: 'solid' }],
  ),
  { id: 'floral', name: 'Romantic Floral', blurb: 'Watercolor peonies in a soft gold frame.', bg: '#FBF6F0', ink: '#2A2326', accent: '#C98A86', gold: '#C5A15B', font: 'italic', names: 'italic', frame: 'round', emblem: null, btn: 'solid', style: 'Floral', colour: 'Pink', season: 'Spring', featured: true },
  { id: 'minimalist', name: 'Modern Minimalist', blurb: 'Green waves, a laurel monogram, quiet type.', bg: '#FAF7F0', ink: '#173B2F', accent: '#123D2F', gold: '#C5A15B', font: 'serif', names: 'caps', frame: null, emblem: 'monogram', btn: 'solid', style: 'Modern', colour: 'Green', season: 'Summer' },
  { id: 'modern', name: 'Elegant Modern', blurb: 'A misty mountain sunrise for your portrait.', bg: '#D9E5EE', ink: '#1F2A2E', accent: '#1F2A2E', gold: '#B98F3E', font: 'serif', names: 'serif', frame: null, emblem: null, btn: 'outline', style: 'Mountains', colour: 'Blue', season: 'Winter' },
  { id: 'classic', name: 'Classic Gold', blurb: 'Ornate gold flourishes and calligraphy.', bg: '#FBF7EE', ink: '#2B2420', accent: '#B98F3E', gold: '#C5A15B', font: 'script', names: 'script', frame: 'double', emblem: 'fleur', btn: 'solid', style: 'Classic and Elegant', colour: 'Gold', season: 'Winter' },
  { id: 'luxury', name: 'Luxury Dark', blurb: 'Green marble veined with gold, under an arch.', bg: '#0B261F', ink: '#F8F5EE', accent: '#D4B26A', gold: '#D4B26A', font: 'serif', names: 'caps', frame: 'arch', emblem: 'rings', btn: 'solid', style: 'Luxury', colour: 'Green', season: 'Winter', featured: true },
  { id: 'botanical', name: 'Botanical Garden', blurb: 'Hand-painted leaves wrapped around an arch.', bg: '#F3F5EC', ink: '#1F4D38', accent: '#5E8A5A', gold: '#C5A15B', font: 'script', names: 'script', frame: 'oval', emblem: null, btn: 'solid', style: 'Botanical Greenery', colour: 'Green', season: 'Spring', badge: 'Most loved' },
  { id: 'midnight', name: 'Midnight Stars', blurb: 'A deep navy sky of gold stars and a crescent moon.', bg: '#0F1B33', ink: '#F4EEDC', accent: '#D8B968', gold: '#D8B968', font: 'serif', names: 'caps', frame: null, emblem: 'rings', btn: 'solid', cover: 'envelope', style: 'Luxury', colour: 'Blue', season: 'Winter', badge: 'New', featured: true },
  { id: 'tropical', name: 'Tropical Palms', blurb: 'Palm fronds and a warm island glow.', bg: '#F6F3E4', ink: '#1E4A3A', accent: '#2F7A57', gold: '#D9A441', font: 'serif', names: 'italic', frame: null, emblem: null, btn: 'solid', style: 'Beach', colour: 'Green', season: 'Summer', badge: 'New' },
  { id: 'lavender', name: 'Lavender Fields', blurb: 'Purple sprigs and a soft lilac wash.', bg: '#F5F1F8', ink: '#3E2F55', accent: '#7B63A8', gold: '#B89AD0', font: 'italic', names: 'italic', frame: null, emblem: null, btn: 'solid', style: 'Floral', colour: 'Purple', season: 'Spring', badge: 'New' },
  { id: 'editorial', name: 'Editorial Mono', blurb: 'Black and white, bold lines and magazine-cover type.', bg: '#F3F1EC', ink: '#121212', accent: '#121212', gold: '#121212', font: 'serif', names: 'caps', frame: null, emblem: null, btn: 'outline', style: 'Modern', colour: 'Black', season: 'Fall', badge: 'New' },
  { id: 'watercolor', name: 'Watercolor Blush', blurb: 'Soft blush, peach and sage washes in a rounded frame.', bg: '#FDF6F2', ink: '#5A3B3B', accent: '#C9777E', gold: '#C9A06A', font: 'italic', names: 'script', frame: null, emblem: null, btn: 'solid', style: 'Floral', colour: 'Peach', season: 'Spring', badge: 'New' },
  { id: 'autumn', name: 'Autumn Harvest', blurb: 'Rust and mustard leaves drifting down.', bg: '#F7EBDD', ink: '#4B2A1B', accent: '#B4532A', gold: '#C98A2B', font: 'serif', names: 'serif', frame: null, emblem: null, btn: 'solid', style: 'Rustic', colour: 'Orange', season: 'Fall', badge: 'New' },
  { id: 'wildflower', name: 'Wildflower Meadow', blurb: 'A meadow of daisies, bluebells and buttercups along the bottom.', bg: '#FBF8EF', ink: '#34452E', accent: '#6E8B52', gold: '#E0AE2E', font: 'italic', names: 'italic', frame: null, emblem: null, btn: 'solid', cover: 'envelope', style: 'Botanical Greenery', colour: 'Green', season: 'Spring', badge: 'New', featured: true },
  { id: 'linebloom', name: 'Line Bloom', blurb: 'One hand-drawn flower in a single fine line.', bg: '#FBF1E4', ink: '#6F4234', accent: '#9A5E4C', gold: '#9A5E4C', font: 'script', names: 'script', frame: null, emblem: null, btn: 'solid', style: 'Floral', colour: 'Cream', season: 'Spring', badge: 'New', featured: true },
  { id: 'frosted', name: 'Frosted Arch', blurb: 'A glass arch floating over a soft green floral wash.', bg: '#DCE8D5', ink: '#23402F', accent: '#4E7A58', gold: '#C9A24E', font: 'serif', names: 'serif', frame: null, emblem: null, btn: 'solid', style: 'Floral', colour: 'Green', season: 'Summer', badge: 'New', featured: true },
  { id: 'baroque', name: 'Baroque Gold', blurb: 'An ornate gold frame with white blossoms in every corner.', bg: '#F8F0DF', ink: '#6A4C1C', accent: '#B88A3E', gold: '#B88A3E', font: 'serif', names: 'caps', frame: null, emblem: 'rings', btn: 'solid', cover: 'envelope', arch: true, style: 'Classic and Elegant', colour: 'Gold', season: 'Fall', badge: 'New', featured: true },
  { id: 'crimson', name: 'Crimson Gold', blurb: 'Deep red, a fine gold lattice and an arched window for your photo.', bg: '#7A1220', ink: '#FBEFD9', accent: '#D9B26A', gold: '#D9B26A', font: 'serif', names: 'caps', frame: null, emblem: 'rings', btn: 'solid', arch: true, style: 'Luxury', colour: 'Burgundy', season: 'Winter', badge: 'Hot', featured: true },
  { id: 'loveletters', name: 'Love Letters', blurb: 'Giant lettering that says it all, with a script line over the top.', bg: '#FFFCF7', ink: '#2A1A1D', accent: '#A31D2E', gold: '#A31D2E', font: 'script', names: 'script', frame: null, emblem: null, btn: 'solid', style: 'Modern', colour: 'Red', season: 'Summer', badge: 'New' },
  { id: 'pearl', name: 'Pearl Ivory', blurb: 'A string of pearls curving into an arch, soft ivory blossoms.', bg: '#EDEBE6', ink: '#6A5A3C', accent: '#A8956B', gold: '#B09A68', font: 'serif', names: 'serif', frame: null, emblem: null, btn: 'solid', arch: true, style: 'Classic and Elegant', colour: 'Cream', season: 'Winter', badge: 'New' },
].map((t) => ({ art: t.id, cover: false, badge: null, featured: false, ...t }))

/**
 * One entry per design. Colour variants (variantOf) stay in TEMPLATES so invitations that already use them keep working,
 * but they are offered as colour options of their design rather than as separate, near-identical templates.
 */
export const TEMPLATE_LIST = TEMPLATES.filter((t) => !t.variantOf).map((t) => ({ ...t, colours: [t, ...TEMPLATES.filter((v) => v.variantOf === t.id)] }))
export const familyOf = (id) => { const t = TEMPLATES.find((x) => x.id === id); return t?.variantOf ?? t?.id ?? id }
export const coloursOf = (id) => TEMPLATE_LIST.find((t) => t.id === familyOf(id))?.colours ?? []

const uniq = (k) => [...new Set(TEMPLATE_LIST.flatMap((t) => t.colours.map((c) => c[k])))].sort()
export const FILTERS = { style: [...new Set(TEMPLATE_LIST.map((t) => t.style))].sort(), colour: uniq('colour'), season: ['Spring', 'Summer', 'Fall', 'Winter'] }
