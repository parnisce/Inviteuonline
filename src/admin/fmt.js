import { format, formatDistanceToNow, parseISO } from 'date-fns'
export const peso = (n) => `₱${Number(n ?? 0).toLocaleString('en-PH', { maximumFractionDigits: 0 })}`
// A bare yyyy-mm-dd is a calendar date, so parse it as local time (new Date() would read it as UTC and can show the day before).
const asDate = (d) => (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? parseISO(d) : new Date(d))
export const dateFmt = (d) => (d ? format(asDate(d), 'MMM d, yyyy') : '—')
export const dateTimeFmt = (d) => (d ? format(new Date(d), 'MMM d, yyyy h:mm a') : '—')
export const ago = (d) => (d ? `${formatDistanceToNow(new Date(d))} ago` : 'Never')
export const bytes = (n) => { n = Number(n ?? 0); if (n < 1024) return `${n} B`; const u = ['KB', 'MB', 'GB', 'TB']; let i = -1; do { n /= 1024; i++ } while (n >= 1024 && i < 3); return `${n.toFixed(1)} ${u[i]}` }
