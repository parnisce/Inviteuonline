import { useEffect } from 'react'
import PublicLayout from '@/components/landing/PublicLayout'
import { SITE } from '@/lib/site'

const UPDATED = 'December 29, 2026'

// Plain-language terms and privacy notice describing what the platform actually does.
// Have a lawyer review them for your business before you rely on them (see LAUNCH_CHECKLIST.md).
const by = () => (SITE.company && SITE.company !== 'EverAfter' ? `, operated by ${SITE.company},` : '')
const contact = () => (SITE.contactEmail ? `by email at ${SITE.contactEmail}` : 'through the contact details shown on this website')

const DOCS = {
  terms: {
    title: 'Terms and Conditions',
    intro: () => `These terms govern your use of EverAfter, a wedding planning and digital invitation service${by()} (“we”, “us”). By creating an account or using the service you agree to them. If you do not agree, please do not use EverAfter.`,
    sections: [
      ['The service', ['EverAfter lets couples plan their wedding (checklist, budget, guests, vendors, seating, timeline), publish a digital invitation with online RSVP and QR passes, and run check-in on the day. Features depend on the plan you choose.', 'Guests can view an invitation and reply to it without creating an account.']],
      ['Your account', ['You must be at least 18 and provide accurate information. You are responsible for keeping your password safe and for everything done through your account. Tell us promptly if you think someone else has access.', 'Wedding team members, coordinators and check-in staff you invite can see and change the information you give them access to. You decide who they are.']],
      ['Plans, trials and payments', ['Paid plans are billed monthly or annually in Philippine pesos (or the currency shown at checkout) through our payment providers. Prices and plan features are shown on the pricing page and may change for future billing periods.', 'A free trial, where offered, gives access to plan features for the trial period shown. Unless you subscribe, the account switches to limited access when the trial ends.', 'If a payment fails we try to tell you and give a grace period of several days before paid features are limited. You can cancel at any time; cancellation stops future renewals and takes effect at the end of the period you have paid for.', 'Refund requests are considered case by case. Contact us and we will respond fairly. Nothing here limits any refund right you have under applicable law.']],
      ['Your content', ['You keep ownership of everything you upload or enter: text, photos, music, guest lists and messages. You give us permission to store, process and display it only as needed to run the service for you, for example showing your invitation to the guests you share it with.', 'You confirm you have the right to use what you upload, including the photos and music in your invitation, and that it does not infringe anyone’s rights. We may remove content that is unlawful, infringing or abusive.']],
      ['Guests and personal data', ['You are responsible for having a proper reason to collect your guests’ details (such as names, contact information, meal needs and RSVP answers) and for using them only for your wedding. We process this information for you to provide the service. See our Privacy Policy.']],
      ['Acceptable use', ['Do not misuse the service: no illegal content, harassment, spam, attempts to break or probe our security, scraping, reselling the service without our agreement, or using invitation links to collect data from people who have not agreed to it.']],
      ['If your subscription ends', ['We do not delete your wedding data because a subscription ends or is cancelled. Your information is kept so you can come back, but access to paid features, publishing and some editing may be limited until you resubscribe. You can ask us to delete your account and data at any time.']],
      ['Availability and changes', ['We work to keep EverAfter available and your data safe, but we cannot promise it will always be uninterrupted or error-free. Please keep your own copies of important information, such as your guest list (you can export it). We may improve, change or retire features and will give reasonable notice of changes that materially reduce what you paid for.']],
      ['Liability', ['The service is provided “as is”. To the fullest extent the law allows, we are not liable for indirect or consequential losses, or for losses caused by events outside our control, such as problems at a venue, vendor, internet or payment provider. Our total liability for any claim is limited to the amount you paid us in the 12 months before the claim. Nothing in these terms limits liability that cannot lawfully be limited.']],
      ['Ending your use', ['You may stop using EverAfter at any time. We may suspend or end an account that seriously or repeatedly breaks these terms, or if required by law, and will explain why where we can.']],
      ['Governing law', ['These terms are governed by the laws of the Republic of the Philippines. Disputes will be brought before the proper courts of the Philippines unless the law gives you the right to go elsewhere.']],
      ['Changes to these terms', ['We may update these terms. If a change is significant we will tell you, for example by email or a notice in the app, before it applies. Continuing to use EverAfter after that means you accept the updated terms.']],
      ['Contact', [() => `Questions about these terms? Reach us ${contact()}.`]],
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    intro: () => `This policy explains what personal information EverAfter${by()} collects, why, who it is shared with and the choices you have. We handle personal data in line with the Philippine Data Privacy Act of 2012 and its rules.`,
    sections: [
      ['What we collect', ['Account details: your name, email address and password (stored securely; we cannot read it).', 'Wedding information you enter: couple names, date, venue, budget, tasks, vendors, seating, timeline, invitation text and designs, photos and music you upload.', 'Guest information you or your guests provide: names, email or phone, group, meal and dietary preferences, RSVP answers, messages in the guestbook and photos guests share.', 'Payment information: handled by our payment providers (Xendit or Stripe). We receive confirmation, the plan, amount and a payment reference. We do not store full card numbers.', 'Technical information: sign-in and security logs, and IP addresses used to prevent abuse and rate-limit requests.']],
      ['Why we use it', ['To provide and secure the service: running your account, showing your invitation to guests, collecting RSVPs, issuing QR passes and recording check-in.', 'To bill you and manage your subscription, and to send service emails such as verification, RSVP confirmations, guest passes, reminders, receipts and renewal notices.', 'To keep the platform safe, prevent fraud and abuse, fix problems and improve the product. We do not sell personal data and we do not run advertising trackers.']],
      ['Who it is shared with', ['Only the services that help us run EverAfter, each under its own terms: Supabase (database, sign-in and file storage), Cloudflare (website hosting), Resend (sending email), Xendit and Stripe (payments), and Google (fonts and embedded maps shown in invitations, which can receive the visitor’s IP address).', 'Your invitation and RSVP page are visible to anyone you give the link or QR code to. Your team members and coordinator see what you allow them to see. We may disclose information if the law requires it.']],
      ['Guest information', ['The couple decides which guest information to collect and why. We process it on the couple’s behalf. If you are a guest and want to see, correct or delete what was collected about you, please contact the couple first; you can also contact us and we will help.']],
      ['How long we keep it', ['We keep your account and wedding data while your account exists, including after a subscription ends, so you can return to it. When you ask us to delete your account we delete or anonymise your personal data, except what we must keep for legal, tax or fraud-prevention reasons, such as payment records.']],
      ['Your rights', ['Under the Data Privacy Act you may ask to access your personal data, correct it, object to or restrict its processing, have it erased or blocked, receive a copy in a common format, and be compensated for damages from unlawful processing. You may also complain to the National Privacy Commission (privacy.gov.ph).', () => `To use these rights, contact us ${contact()}. We will answer within a reasonable time and may need to confirm who you are first.`]],
      ['Security', ['Data is encrypted in transit, access is limited by strict account-level rules in the database so each wedding’s data is separated from others, administrative actions are logged, and payment webhooks are verified. No system is perfectly secure, so please use a strong, unique password.']],
      ['Cookies and similar storage', ['We use only what is necessary: your browser stores a sign-in session so you stay logged in, and your “remember me” choice. We do not use advertising or cross-site tracking cookies.']],
      ['Where data is stored', ['Our providers may store and process data on servers outside the Philippines. We choose providers with appropriate safeguards and use them only to deliver the service.']],
      ['Children', ['EverAfter is meant for adults planning a wedding. It is not directed to children under 18.']],
      ['Changes to this policy', ['We may update this policy and will show the new date below. For significant changes we will notify account holders.']],
      ['Contact', [() => `Questions or requests about your data? Contact us ${contact()}.`]],
    ],
  },
}

export default function LegalPage({ kind }) {
  const doc = DOCS[kind]
  useEffect(() => { document.title = `${doc.title} · EverAfter` }, [doc.title])
  return (
    <PublicLayout>
      <article className="mx-auto max-w-3xl px-5 py-16 md:py-20">
        <h1 className="font-display text-4xl font-medium text-forest md:text-5xl">{doc.title}</h1>
        <p className="mt-2 text-sm text-forest/60">Last updated {UPDATED}</p>
        <p className="mt-8 leading-relaxed text-forest/85">{doc.intro()}</p>
        {doc.sections.map(([h, paras], i) => (
          <section key={h} className="mt-9">
            <h2 className="font-display text-2xl font-semibold text-forest">{i + 1}. {h}</h2>
            {paras.map((p, j) => <p key={j} className="mt-3 leading-relaxed text-forest/85">{typeof p === 'function' ? p() : p}</p>)}
          </section>
        ))}
      </article>
    </PublicLayout>
  )
}
