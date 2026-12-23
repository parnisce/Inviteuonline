import { supabase } from '@/lib/supabase'
import { unwrap } from './useAsync'

// All of these are plain table writes; the database (RLS + triggers) enforces super-admin-only and logs them.
export async function changePlan(userId, { plan_id, billing_period, discount_percent }) {
  const { data: existing } = await supabase.from('subscriptions').select('id,status').eq('user_id', userId).maybeSingle()
  if (existing) return unwrap(await supabase.from('subscriptions').update({ plan_id, billing_period, discount_percent: Number(discount_percent) || 0 }).eq('id', existing.id).select())
  return unwrap(await supabase.from('subscriptions').insert({ user_id: userId, plan_id, billing_period, discount_percent: Number(discount_percent) || 0, status: 'active' }).select())
}

export async function extendTrial(userId, days) {
  const { data: sub } = await supabase.from('subscriptions').select('id,trial_ends_at').eq('user_id', userId).maybeSingle()
  if (!sub) throw new Error('This account has no subscription yet — assign a plan first.')
  const base = Math.max(Date.now(), sub.trial_ends_at ? new Date(sub.trial_ends_at).getTime() : 0)
  return unwrap(await supabase.from('subscriptions').update({ status: 'trialing', trial_ends_at: new Date(base + days * 864e5).toISOString() }).eq('id', sub.id).select())
}

export async function cancelSubscription(userId) {
  const rows = unwrap(await supabase.from('subscriptions').update({ status: 'cancelled', cancelled_at: new Date().toISOString() }).eq('user_id', userId).select())
  if (!rows.length) throw new Error('This account has no subscription to cancel.')
  return rows // wedding data is never deleted on cancellation
}

export async function setSuspended(userId, suspended) {
  const rows = unwrap(await supabase.from('profiles').update({ status: suspended ? 'suspended' : 'active' }).eq('id', userId).select())
  if (!rows.length) throw new Error('Account not found.')
  return rows
}

export async function renameUser(userId, full_name) {
  return unwrap(await supabase.from('profiles').update({ full_name }).eq('id', userId).select())
}
