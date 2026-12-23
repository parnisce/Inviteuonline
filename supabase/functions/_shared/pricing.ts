// Price calculation lives on the server only. The browser never sends an amount.
export type PlanRow = { id: string; monthly_price: number | null; annual_price: number | null; currency?: string }
export type Billing = 'monthly' | 'annual'

export function computePrice(plan: PlanRow, billing: Billing, discountPercent: number): number {
  const base = billing === 'annual' ? plan.annual_price : plan.monthly_price
  if (base == null || !(Number(base) > 0)) throw new Error('plan_not_purchasable')
  const pct = Math.min(100, Math.max(0, Math.trunc(Number(discountPercent) || 0)))
  const cents = Math.round(Number(base) * (100 - pct))   // pesos * 100
  return cents / 100
}
export const isBilling = (v: unknown): v is Billing => v === 'monthly' || v === 'annual'
