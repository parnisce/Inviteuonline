import Brand from '@/components/Brand'
import Botanical from '@/components/Botanical'
import { Heart } from '@/components/Brand'

/** Split screen: romantic brand panel (left) + ivory form panel (right). */
export default function AuthLayout({ switchLink, children }) {
  return (
    <main className="grid min-h-screen bg-ivory lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden overflow-hidden bg-deep lg:block">
        {/* Drop a romantic photograph at /public/images/auth-couple.jpg to use it here. */}
        <img src="/images/auth-couple.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none' }} />
        <div className="absolute inset-0 bg-gradient-to-br from-forest via-deep to-deep opacity-90" />
        <Botanical className="absolute -left-8 top-0 h-80 opacity-25" />
        <Botanical className="absolute -right-8 bottom-0 h-80 opacity-25" flip />
        <div className="relative flex h-full flex-col items-center justify-center px-14 text-center text-warm">
          <article className="relative w-72 -rotate-2 rounded-2xl border border-gold/50 bg-forest p-9 shadow-2xl">
            <div className="pointer-events-none absolute inset-2 rounded-xl border border-gold/30" />
            <Heart className="mx-auto h-9 w-9" />
            <p className="mt-3 font-display text-4xl font-semibold">EverAfter</p>
            <p className="mt-1 text-[0.6rem] font-semibold uppercase tracking-[0.35em] text-gold">Wedding Planner</p>
            <span className="mx-auto mt-5 block h-px w-12 bg-gold/60" />
            <p className="mt-4 font-display text-lg italic text-warm/80">Your Wedding. Beautifully Organized.</p>
          </article>
        </div>
      </section>

      <section className="flex flex-col px-6 pb-10 pt-6 sm:px-10 lg:px-16">
        <div className="flex items-center justify-between">
          <Brand className="lg:invisible" />
          <div className="text-sm text-forest/75">{switchLink}</div>
        </div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-8">
          <div className="hidden justify-center lg:flex"><Brand className="mb-8" /></div>
          {children}
        </div>
      </section>
    </main>
  )
}
