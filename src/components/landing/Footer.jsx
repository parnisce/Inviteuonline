import { Link } from 'react-router-dom'
import Brand from '@/components/Brand'
import Icon from '@/components/Icon'

// Replace with the real brand profiles before launch.
const SOCIAL = [['instagram', 'Instagram', 'https://www.instagram.com/'], ['facebook', 'Facebook', 'https://www.facebook.com/'], ['pinterest', 'Pinterest', 'https://www.pinterest.com/']]

export default function Footer() {
  return (
    <footer id="about" className="bg-deep text-warm/80">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-16 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Brand light />
          <p className="mt-4 max-w-xs text-sm leading-relaxed">About EverAfter: an all-in-one platform that helps couples plan, invite and celebrate — beautifully organized.</p>
          <div className="mt-5 flex gap-3">
            {SOCIAL.map(([icon, label, href]) => (
              <a key={label} href={href} target="_blank" rel="noopener noreferrer" aria-label={label} className="flex h-9 w-9 items-center justify-center rounded-full border border-warm/20 transition hover:border-gold hover:text-gold"><Icon name={icon} className="h-4 w-4" /></a>
            ))}
          </div>
        </div>
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-widest text-gold">Product</h3>
          <ul className="mt-4 space-y-2 text-sm">
            <li><a href="/#features" className="hover:text-gold">Features</a></li>
            <li><Link to="/pricing" className="hover:text-gold">Pricing</Link></li>
            <li><Link to="/templates" className="hover:text-gold">Invitation Templates</Link></li>
            <li><a href="/#faq" className="hover:text-gold">FAQ</a></li>
          </ul>
        </div>
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-widest text-gold">Company</h3>
          <ul className="mt-4 space-y-2 text-sm">
            <li><a href="/#about" className="hover:text-gold">About EverAfter</a></li>
            <li><a href="mailto:hello@everafter.app" className="hover:text-gold">Contact</a></li>
          </ul>
        </div>
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-widest text-gold">Legal</h3>
          <ul className="mt-4 space-y-2 text-sm">
            <li><Link to="/terms" className="hover:text-gold">Terms and Conditions</Link></li>
            <li><Link to="/privacy" className="hover:text-gold">Privacy Policy</Link></li>
          </ul>
        </div>
      </div>
      <p className="border-t border-warm/10 py-5 text-center text-xs text-warm/50">&copy; {new Date().getFullYear()} EverAfter. All rights reserved.</p>
    </footer>
  )
}
