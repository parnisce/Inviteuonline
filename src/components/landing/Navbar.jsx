import { useState } from 'react'
import { Link } from 'react-router-dom'
import Brand from '@/components/Brand'
import Icon from '@/components/Icon'
import useSession from '@/lib/useSession'
import { signOut } from '@/lib/auth'

const LINKS = [
  { href: '/#features', label: 'Features' },
  { href: '/#templates', label: 'Templates' },
  { href: '/#how', label: 'How It Works' },
  { href: '/#pricing', label: 'Pricing' },
  { href: '/#about', label: 'About' },
]

export default function Navbar() {
  const [open, setOpen] = useState(false)
  const { session, loading } = useSession()

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-ivory/90 backdrop-blur-md">
      <nav className="mx-auto flex h-[4.5rem] max-w-7xl items-center justify-between px-5">
        <Brand />
        <ul className="hidden items-center gap-8 whitespace-nowrap text-sm font-medium text-forest lg:flex">
          {LINKS.map((l) => (
            <li key={l.href}><a className="transition hover:text-gold" href={l.href}>{l.label}</a></li>
          ))}
        </ul>
        <div className="hidden items-center gap-5 whitespace-nowrap lg:flex">
          {loading ? null : session ? (
            <>
              <Link to="/go" className="rounded-md bg-forest px-5 py-2.5 text-sm font-semibold text-warm hover:bg-deep">My Dashboard</Link>
              <button type="button" onClick={signOut} className="text-sm font-medium text-forest hover:text-gold">Log out</button>
            </>
          ) : (
            <>
              <Link to="/login" className="text-sm font-medium text-forest hover:text-gold">Log In</Link>
              <Link to="/register" className="rounded-md bg-forest px-5 py-2.5 text-sm font-semibold text-warm transition hover:bg-deep">Start Free Trial</Link>
            </>
          )}
        </div>
        <button type="button" onClick={() => setOpen(!open)} className="flex h-10 w-10 items-center justify-center rounded-full border border-line text-forest lg:hidden" aria-label="Toggle menu" aria-expanded={open}>
          <Icon name={open ? 'close' : 'menu'} className="h-4 w-4" />
        </button>
      </nav>
      {open && (
        <div className="border-t border-line bg-ivory px-5 pb-5 pt-3 lg:hidden">
          <ul className="flex flex-col text-sm font-medium text-forest">
            {LINKS.map((l) => (
              <li key={l.href}><a className="block rounded-lg px-2 py-2.5 hover:bg-sage" href={l.href} onClick={() => setOpen(false)}>{l.label}</a></li>
            ))}
          </ul>
          {session ? (
            <button type="button" onClick={() => { signOut(); setOpen(false) }} className="mt-3 block w-full rounded-md border border-line px-4 py-2.5 text-sm font-semibold text-forest">Log out</button>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Link to="/login" onClick={() => setOpen(false)} className="rounded-md border border-line px-4 py-2.5 text-center text-sm font-semibold text-forest">Log In</Link>
              <Link to="/register" onClick={() => setOpen(false)} className="rounded-md bg-forest px-4 py-2.5 text-center text-sm font-semibold text-warm">Start Free Trial</Link>
            </div>
          )}
        </div>
      )}
    </header>
  )
}
