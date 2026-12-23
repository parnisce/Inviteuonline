import { Link } from 'react-router-dom'

export function Heart({ className = 'h-7 w-7' }) {
  return (
    <svg viewBox="0 0 48 44" className={className} fill="none" stroke="#C5A15B" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M24 40C10 30 4 22 4 14.5 4 9 8.2 5 13.2 5c4.2 0 8 2.6 10.8 7C26.800 7.600 30.600 5 34.800 5 39.800 5 44 9 44 14.500 44 22 38 30 24 40Z" />
      <path d="M17 18c2.500-3 6-3 7 .5 1-3.500 4.500-3.500 7-.5" strokeWidth="1.8" />
    </svg>
  )
}

export default function Brand({ light = false, to = '/', className = '' }) {
  return (
    <Link to={to} className={`inline-flex flex-col items-center leading-none ${className}`} aria-label="EverAfter home">
      <Heart className="h-6 w-6" />
      <span className={`font-display text-[1.65rem] font-semibold tracking-tight ${light ? 'text-warm' : 'text-forest'}`}>EverAfter</span>
      <span className="mt-0.5 text-[0.5rem] font-semibold uppercase tracking-[0.32em] text-gold">Wedding Planner</span>
    </Link>
  )
}
