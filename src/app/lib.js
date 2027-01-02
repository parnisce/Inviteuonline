import { supabase } from '@/lib/supabase'
import { isInlineImage } from '@/lib/inlineImage'

export const publicUrl = (slug) => `${window.location.origin}/w/${slug}`
export const mediaUrl = (path) => (isInlineImage(path) ? path : supabase.storage.from('wedding-media').getPublicUrl(path).data.publicUrl)
export const audioUrl = (path) => supabase.storage.from('wedding-audio').getPublicUrl(path).data.publicUrl
export async function openPrivate(path, toast) {
  const { data, error } = await supabase.storage.from('wedding-private').createSignedUrl(path, 120)
  if (error) return toast?.(error.message, 'error')
  window.open(data.signedUrl, '_blank', 'noopener')
}
/** Turns DB error codes thrown by our functions/triggers into plain language. */
export function friendlyDbError(e) {
  const m = e?.message ?? String(e)
  if (/guest_limit_reached:(\d+)/.test(m)) return `Your plan allows up to ${m.match(/guest_limit_reached:(\d+)/)[1]} guests. Upgrade to add more.`
  if (/collaborator_limit_reached:(\d+)/.test(m)) return `Your plan allows ${m.match(/collaborator_limit_reached:(\d+)/)[1]} team members. Upgrade to add more.`
  if (/feature_not_in_plan:(\w+)/.test(m)) return `That feature (${m.match(/feature_not_in_plan:(\w+)/)[1].replace('_', ' ')}) isn't included in your current plan.`
  if (/rate_limited/.test(m)) return 'Too many requests. Please wait a little and try again.'
  if (/not_published/.test(m)) return 'Publish your invitation first, then send it to guests.'
  if (/row-level security|42501/.test(m)) return 'Your subscription or role does not allow this change.'
  if (/duplicate key|unique/.test(m)) return 'That value is already taken.'
  if (/user_not_found/.test(m)) return 'No Nuptera account uses that email yet. Ask them to register first.'
  if (/invalid_slug/.test(m)) return 'Use 3–60 lowercase letters, numbers and single hyphens.'
  return m
}
