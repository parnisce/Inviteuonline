import { useEffect } from 'react'
import PublicLayout from '@/components/landing/PublicLayout'
import Pricing from '@/components/landing/Pricing'
import FAQ from '@/components/landing/FAQ'

export default function PricingPage() {
  useEffect(() => { document.title = 'Pricing · EverAfter' }, [])
  return <PublicLayout><Pricing /><FAQ /></PublicLayout>
}
