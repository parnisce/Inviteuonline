import PublicLayout from '@/components/landing/PublicLayout'
import Hero from '@/components/landing/Hero'
import Features from '@/components/landing/Features'
import HowItWorks from '@/components/landing/HowItWorks'
import Templates from '@/components/landing/Templates'
import DashboardPreview from '@/components/landing/DashboardPreview'
import QRSection from '@/components/landing/QRSection'
import Pricing from '@/components/landing/Pricing'
import Testimonials from '@/components/landing/Testimonials'
import { SITE } from '@/lib/site'
import FAQ from '@/components/landing/FAQ'
import CTA from '@/components/landing/CTA'
import { useSeo } from '@/lib/useSeo'

export default function Home() {
  useSeo('/')
  return (
    <PublicLayout>
      <Hero /><Features /><HowItWorks /><Templates /><DashboardPreview /><QRSection />
      <Pricing />{SITE.showTestimonials && <Testimonials />}<FAQ /><CTA />
    </PublicLayout>
  )
}
