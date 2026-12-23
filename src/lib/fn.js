import { supabase } from '@/lib/supabase'

/** Calls a Supabase Edge Function as the signed-in user. Returns { data, error } with a readable error code. */
export async function callFunction(name, body) {
  const { data, error } = await supabase.functions.invoke(name, { body })
  if (!error) return { data }
  let code = error.message
  try { const j = await error.context?.json?.(); if (j?.error) code = j.error } catch { /* non-JSON error */ }
  return { error: code }
}
export const PAYMENT_PROVIDERS = (import.meta.env.VITE_PAYMENT_PROVIDERS ?? '').split(',').map((s) => s.trim()).filter((s) => s === 'xendit' || s === 'stripe')
const MSG = { invalid_promo: 'That promo code isn’t valid for this plan.', too_many_attempts: 'Too many attempts. Please try again in an hour.', plan_unavailable: 'That plan isn’t available right now.', provider_error: 'The payment provider is unavailable. Please try again shortly.', unauthorized: 'Please sign in again.', amount_too_low: 'That amount is below the payment minimum.' }
export const fnError = (code) => MSG[code] ?? 'Something went wrong. Please try again.'
