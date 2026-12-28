import { Link } from 'react-router-dom'
import Reveal from '@/components/Reveal'
import Icon from '@/components/Icon'
import { TEMPLATE_LIST } from '@/data/templates'
import TemplateCard from './TemplateCard'

export default function Templates() {
  return (
    <section id="templates" className="bg-ivory py-24">
      <div className="mx-auto max-w-7xl px-5">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">Invitation Templates</p>
          <h2 className="mt-3 font-display text-4xl font-medium text-forest md:text-5xl">A Design for Every Love Story.</h2>
          <p className="mt-4 text-forest/75">Pick a style, make it yours, and share it as a personal wedding website.</p>
        </Reveal>
        <Reveal stagger className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {TEMPLATE_LIST.filter((t) => t.featured).map((t) => <TemplateCard key={t.id} t={t} />)}
        </Reveal>
        <div className="mt-10 text-center">
          <Link to="/templates" className="inline-flex items-center gap-2 rounded-md bg-forest px-6 py-3 text-sm font-semibold text-warm hover:bg-deep">Browse the template gallery <Icon name="arrow" className="h-4 w-4" /></Link>
        </div>
      </div>
    </section>
  )
}
