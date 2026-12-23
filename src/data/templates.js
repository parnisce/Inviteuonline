// The six invitation styles. `accent` colors buttons/emphasis, `gold` colors frames, ornaments and the ampersand.
// names: how the couple's names are set. frame/emblem/btn: structure of the title block (see TemplateArt).
export const TEMPLATES = [
  { id: 'green', name: 'Forest Banner', blurb: 'Ivory paper, deep-green section banners, maps and a timeline.', bg: '#FFF7EB', ink: '#1F3A25', accent: '#1F3A25', gold: '#B8976B', font: 'serif', names: 'serif', frame: 'double', emblem: 'monogram', btn: 'solid', banner: true },
  { id: 'brown', name: 'Minimalism Brown', blurb: 'Warm earthy tones, dried flowers and a taped polaroid.', bg: '#F1E6D8', ink: '#6B5648', accent: '#7A6558', gold: '#B8976B', font: 'serif', names: 'italic', frame: null, emblem: 'heart', btn: 'solid', polaroid: true, cover: true },
  { id: 'floral', name: 'Romantic Floral', blurb: 'Watercolor peonies in a soft gold frame.', bg: '#FBF6F0', ink: '#2A2326', accent: '#C98A86', gold: '#C5A15B', font: 'italic', names: 'italic', frame: 'round', emblem: null, btn: 'solid' },
  { id: 'minimalist', name: 'Modern Minimalist', blurb: 'Green waves, a laurel monogram, quiet type.', bg: '#FAF7F0', ink: '#173B2F', accent: '#123D2F', gold: '#C5A15B', font: 'serif', names: 'caps', frame: null, emblem: 'monogram', btn: 'solid' },
  { id: 'modern', name: 'Elegant Modern', blurb: 'A misty mountain sunrise for your portrait.', bg: '#D9E5EE', ink: '#1F2A2E', accent: '#1F2A2E', gold: '#B98F3E', font: 'serif', names: 'serif', frame: null, emblem: null, btn: 'outline' },
  { id: 'classic', name: 'Classic Gold', blurb: 'Ornate gold flourishes and calligraphy.', bg: '#FBF7EE', ink: '#2B2420', accent: '#B98F3E', gold: '#C5A15B', font: 'script', names: 'script', frame: 'double', emblem: 'fleur', btn: 'solid' },
  { id: 'luxury', name: 'Luxury Dark', blurb: 'Green marble veined with gold, under an arch.', bg: '#0B261F', ink: '#F8F5EE', accent: '#D4B26A', gold: '#D4B26A', font: 'serif', names: 'caps', frame: 'arch', emblem: 'rings', btn: 'solid' },
  { id: 'botanical', name: 'Botanical Garden', blurb: 'Hand-painted leaves wrapped around an arch.', bg: '#F3F5EC', ink: '#1F4D38', accent: '#5E8A5A', gold: '#C5A15B', font: 'script', names: 'script', frame: 'oval', emblem: null, btn: 'solid' },
]
