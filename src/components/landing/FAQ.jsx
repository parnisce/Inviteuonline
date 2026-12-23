import Reveal from '@/components/Reveal'

const FAQS = [
  ['What is EverAfter?', 'An all-in-one wedding planning platform: checklist, budget, guest list, digital invitation, online RSVP, QR check-in and more, in one workspace.'],
  ['Can both partners manage the wedding?', 'Yes. Invite your partner (and, on supported plans, family or a coordinator) to your workspace with their own login.'],
  ['Can guests RSVP without creating an account?', 'Yes. Guests open your invitation link or scan your QR code and reply right away. No account or app needed.'],
  ['How do wedding QR codes work?', 'Your invitation has a public QR code that opens your wedding site. On the Premium plan each confirmed guest also gets a unique QR pass that staff scan at the entrance.'],
  ['Can I customize my invitation?', 'Yes. Choose a template, then edit text, photos, colors, fonts and sections. Premium adds advanced customization and premium templates.'],
  ['Can I change my subscription?', 'You can upgrade, downgrade or cancel at any time from your Subscription page.'],
  ['What happens after my wedding?', 'Your wedding data is never deleted when a subscription ends. You keep access to export your information.'],
  ['Can my wedding coordinator access the platform?', 'Yes, on the Premium plan you can give your coordinator access to the timeline, guest list and check-in tools.'],
]

export default function FAQ() {
  return (
    <section id="faq" className="bg-ivory py-24">
      <div className="mx-auto max-w-3xl px-5">
        <Reveal className="text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">FAQ</p>
          <h2 className="mt-3 font-display text-4xl font-medium text-forest md:text-5xl">Questions, answered.</h2>
        </Reveal>
        <Reveal className="mt-10 divide-y divide-line rounded-2xl border border-line bg-warm">
          {FAQS.map(([q, a]) => (
            <details key={q} className="group p-5">
              <summary className="flex cursor-pointer items-center justify-between gap-4 font-semibold text-forest">
                {q}
                <span className="text-xl text-gold transition group-open:rotate-45" aria-hidden="true">+</span>
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-forest/75">{a}</p>
            </details>
          ))}
        </Reveal>
      </div>
    </section>
  )
}
