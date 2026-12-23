import { Link } from 'react-router-dom'
import Reveal from '@/components/Reveal'
import Botanical from '@/components/Botanical'

export default function CTA() {
  return (
    <section className="relative overflow-hidden bg-forest py-24 text-center text-warm">
      <Botanical className="absolute -left-4 bottom-0 h-64 opacity-20" />
      <Botanical className="absolute -right-4 bottom-0 h-64 opacity-20" flip />
      <Reveal className="relative mx-auto max-w-2xl px-5">
        <h2 className="font-display text-5xl font-medium md:text-6xl">Your Dream Wedding Starts Here.</h2>
        <p className="mx-auto mt-4 max-w-lg text-warm/75">Bring every detail together and enjoy a more organized wedding planning experience.</p>
        <Link to="/register" className="mt-8 inline-block rounded-md bg-gold px-8 py-3.5 text-sm font-semibold text-deep transition hover:bg-warm">Start Your Free Trial</Link>
      </Reveal>
    </section>
  )
}
