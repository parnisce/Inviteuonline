import PublicLayout from '@/components/landing/PublicLayout'
import Pricing from '@/components/landing/Pricing'
import FAQ from '@/components/landing/FAQ'
import { useSeo } from '@/lib/useSeo'

export default function PricingPage() {
  useSeo('/pricing')
  return <PublicLayout><Pricing /><FAQ /></PublicLayout>
}
