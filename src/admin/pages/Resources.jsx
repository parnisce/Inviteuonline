import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import ResourcePage from '../ResourcePage'
import { TemplatePreview } from '@/components/landing/TemplateCard'
import { TEMPLATES } from '@/data/templates'
import { Badge, Btn, Modal } from '../ui'
import { ago, dateFmt, dateTimeFmt, peso } from '../fmt'
import { unwrap } from '../useAsync'

const yes = ({ getValue }) => (getValue() ? <Badge tone="green">Yes</Badge> : <Badge tone="gray">No</Badge>)
const lim = ({ getValue }) => getValue() ?? 'Unlimited'

export const PlansPage = () => (
  <ResourcePage table="plans" title="Plans & Pricing" subtitle="Prices and features shown on the public pricing page come from here." order="sort_order" ascending createLabel="New plan"
    defaults={{ monthly_price: 0, annual_price: 0, sort_order: 10, is_active: true, features: [] }}
    columns={[{ header: 'Plan', accessorKey: 'name', cell: ({ getValue }) => <b>{getValue()}</b> }, { header: 'Monthly', accessorKey: 'monthly_price', cell: ({ getValue }) => peso(getValue()) }, { header: 'Annual', accessorKey: 'annual_price', cell: ({ getValue }) => peso(getValue()) },
      { header: 'Recommended', accessorKey: 'is_recommended', cell: yes }, { header: 'Available', accessorKey: 'is_active', cell: yes }, { header: 'Features', id: 'f', accessorFn: (r) => r.features?.length ?? 0 }]}
    fields={[{ name: 'id', label: 'Plan ID (lowercase, permanent)', createOnly: true, required: true }, { name: 'name', label: 'Name', required: true }, { name: 'tagline', label: 'Tagline' },
      { name: 'monthly_price', label: 'Monthly price (PHP)', type: 'number', step: '0.01' }, { name: 'annual_price', label: 'Annual price (PHP)', type: 'number', step: '0.01' },
      { name: 'inherits_from', label: '"Everything in …" plan ID (optional)', help: 'e.g. basic', type: 'text' }, { name: 'features', label: 'Features (one per line)', type: 'lines', rows: 8 },
      { name: 'sort_order', label: 'Sort order', type: 'number' }, { name: 'is_recommended', label: 'Highlight as recommended', type: 'checkbox' }, { name: 'is_active', label: 'Available to customers', type: 'checkbox' }]} />
)

export const FeaturesPage = () => (
  <ResourcePage table="plans" title="Features & Limits" subtitle="Per-plan limits. These feed the entitlement checks enforced in the database (Phase 4). Leave blank for unlimited." order="sort_order" ascending canCreate={false}
    columns={[{ header: 'Plan', accessorKey: 'name', cell: ({ getValue }) => <b>{getValue()}</b> }, { header: 'Guests', accessorKey: 'guest_limit', cell: lim }, { header: 'Storage (MB)', accessorKey: 'storage_limit_mb', cell: lim }, { header: 'Collaborators', accessorKey: 'collaborator_limit', cell: lim }, { header: 'Trial (days)', accessorKey: 'trial_days' }]}
    fields={[{ name: 'guest_limit', label: 'Guest limit', type: 'number' }, { name: 'storage_limit_mb', label: 'Storage limit (MB)', type: 'number' }, { name: 'collaborator_limit', label: 'Collaborator limit', type: 'number' }, { name: 'ai_monthly_messages', label: 'AI messages per month', type: 'number' }, { name: 'trial_days', label: 'Trial duration (days)', type: 'number' }, { name: 'feature_keys', label: 'Feature keys (one per line)', type: 'lines', rows: 10, help: 'Enforced by the database. Known keys: invitation, rsvp, qr_public, custom_url, reminders, meals, premium_templates, advanced_invitation, guest_qr, checkin, seating, coordinator, timeline, guestbook, photos.' }]} />
)

function Preview({ row }) {
  const [open, setOpen] = useState(false)
  const t = TEMPLATES.find((x) => x.id === row.category) ?? TEMPLATES[3]
  return (<><Btn variant="ghost" className="!px-2.5 !py-1 text-xs" onClick={() => setOpen(true)}>Preview</Btn>
    {open && <Modal title={row.name} onClose={() => setOpen(false)}><div className="mx-auto max-w-xs"><TemplatePreview t={t} /></div><p className="mt-3 text-center text-xs text-forest/60">Style preview for the “{row.category}” category.</p></Modal>}</>)
}
export const TemplatesPage = () => (
  <ResourcePage table="invitation_templates" title="Invitation Templates" subtitle="Create, categorise, publish and unpublish invitation designs." canDelete createLabel="New template" defaults={{ category: 'classic', is_published: false, is_premium: false, config: {} }}
    rowActions={(row, reload, toast) => (<><Preview row={row} /><Btn variant="ghost" className="!px-2.5 !py-1 text-xs" onClick={async () => { try { unwrap(await supabase.from('invitation_templates').update({ is_published: !row.is_published }).eq('id', row.id).select()); toast(row.is_published ? 'Unpublished.' : 'Published.'); reload() } catch (e) { toast(e.message, 'error') } }}>{row.is_published ? 'Unpublish' : 'Publish'}</Btn></>)}
    columns={[{ header: 'Name', accessorKey: 'name', cell: ({ getValue }) => <b>{getValue()}</b> }, { header: 'Category', accessorKey: 'category', cell: ({ getValue }) => <span className="capitalize">{getValue()}</span> }, { header: 'Premium', accessorKey: 'is_premium', cell: yes }, { header: 'Published', accessorKey: 'is_published', cell: yes }, { header: 'Created', accessorKey: 'created_at', cell: ({ getValue }) => dateFmt(getValue()) }]}
    fields={[{ name: 'name', label: 'Name', required: true }, { name: 'slug', label: 'Slug (unique)', required: true }, { name: 'category', label: 'Category', type: 'select', options: TEMPLATES.map((t) => t.id) }, { name: 'description', label: 'Description', type: 'textarea', rows: 3 },
      { name: 'is_premium', label: 'Premium-only template', type: 'checkbox' }, { name: 'is_published', label: 'Published', type: 'checkbox' }, { name: 'config', label: 'Design config (JSON)', type: 'json', rows: 6 }]} />
)

export const PromosPage = () => (
  <ResourcePage table="promo_codes" title="Promo Codes" subtitle="Discount codes. Redemption is enforced server-side at checkout (Phase 5)." canDelete createLabel="New code" defaults={{ discount_percent: 10, is_active: true }}
    columns={[{ header: 'Code', accessorKey: 'code', cell: ({ getValue }) => <code className="font-semibold">{getValue()}</code> }, { header: 'Discount', accessorKey: 'discount_percent', cell: ({ getValue }) => `${getValue()}%` }, { header: 'Plan', accessorKey: 'plan_id', cell: ({ getValue }) => getValue() ?? 'Any' },
      { header: 'Used', id: 'u', accessorFn: (r) => `${r.redeemed_count}${r.max_redemptions ? ` / ${r.max_redemptions}` : ''}` }, { header: 'Expires', accessorKey: 'expires_at', cell: ({ getValue }) => dateFmt(getValue()) }, { header: 'Active', accessorKey: 'is_active', cell: yes }]}
    fields={[{ name: 'code', label: 'Code (e.g. SPRING25)', required: true, createOnly: true }, { name: 'discount_percent', label: 'Discount %', type: 'number', required: true }, { name: 'plan_id', label: 'Restrict to plan ID (optional)' }, { name: 'max_redemptions', label: 'Max redemptions (blank = unlimited)', type: 'number' }, { name: 'is_active', label: 'Active', type: 'checkbox' }]} />
)

export const AnnouncementsPage = () => (
  <ResourcePage table="announcements" title="Announcements" subtitle="Messages shown to signed-in users once published." canDelete createLabel="New announcement" defaults={{ audience: 'all', is_published: false }}
    rowActions={(row, reload, toast) => (<Btn variant="ghost" className="!px-2.5 !py-1 text-xs" onClick={async () => { try { unwrap(await supabase.from('announcements').update({ is_published: !row.is_published, published_at: row.is_published ? null : new Date().toISOString() }).eq('id', row.id).select()); toast(row.is_published ? 'Unpublished.' : 'Published.'); reload() } catch (e) { toast(e.message, 'error') } }}>{row.is_published ? 'Unpublish' : 'Publish'}</Btn>)}
    columns={[{ header: 'Title', accessorKey: 'title', cell: ({ getValue }) => <b>{getValue()}</b> }, { header: 'Audience', accessorKey: 'audience' }, { header: 'Status', accessorKey: 'is_published', cell: ({ getValue }) => <Badge>{getValue() ? 'published' : 'draft'}</Badge> }, { header: 'Published', accessorKey: 'published_at', cell: ({ getValue }) => dateTimeFmt(getValue()) }]}
    fields={[{ name: 'title', label: 'Title', required: true }, { name: 'body', label: 'Message', type: 'textarea', rows: 5 }, { name: 'audience', label: 'Audience', type: 'select', options: ['all', 'couples', 'coordinators'] }]} />
)

export const SupportPage = () => (
  <ResourcePage table="support_tickets" title="Support Tickets" subtitle="Triage and resolve customer requests." canCreate={false}
    columns={[{ header: 'Subject', accessorKey: 'subject', cell: ({ getValue }) => <b>{getValue()}</b> }, { header: 'Priority', accessorKey: 'priority', cell: ({ getValue }) => <Badge>{getValue()}</Badge> }, { header: 'Status', accessorKey: 'status', cell: ({ getValue }) => <Badge>{getValue()}</Badge> }, { header: 'Opened', accessorKey: 'created_at', cell: ({ getValue }) => dateTimeFmt(getValue()) }]}
    fields={[{ name: 'subject', label: 'Subject', readonly: true }, { name: 'body', label: 'Customer message', readonly: true }, { name: 'status', label: 'Status', type: 'select', options: ['open', 'pending', 'resolved', 'closed'] }, { name: 'priority', label: 'Priority', type: 'select', options: ['low', 'medium', 'high'] }, { name: 'admin_notes', label: 'Internal notes', type: 'textarea' }]}
    empty="No support tickets. Couples can open them from their dashboard (Phase 4)." />
)

export const InquiriesPage = () => (
  <ResourcePage table="contact_inquiries" title="Inquiries" subtitle="Messages sent from the public Contact page. Reply by email, then mark them replied." canCreate={false} canDelete
    columns={[{ header: 'From', accessorKey: 'name', cell: ({ row }) => <div><b>{row.original.name}</b><div className="text-xs text-forest/60">{row.original.email}</div></div> },
      { header: 'Topic', accessorKey: 'topic', cell: ({ getValue }) => <span className="capitalize">{getValue()}</span> },
      { header: 'Message', accessorKey: 'message', cell: ({ getValue }) => <span className="line-clamp-2 max-w-md text-forest/80">{getValue()}</span> },
      { header: 'Status', accessorKey: 'status', cell: ({ getValue }) => <Badge>{getValue()}</Badge> },
      { header: 'Received', accessorKey: 'created_at', cell: ({ getValue }) => ago(getValue()) }]}
    fields={[{ name: 'name', label: 'Name', readonly: true }, { name: 'email', label: 'Email (reply to this address)', readonly: true }, { name: 'topic', label: 'Topic', readonly: true }, { name: 'message', label: 'Message', readonly: true },
      { name: 'status', label: 'Status', type: 'select', options: ['new', 'read', 'replied', 'archived'] }, { name: 'admin_notes', label: 'Private notes (not shown to the sender)', type: 'textarea', rows: 4 }]}
    empty="No inquiries yet. Messages from the Contact page appear here." />
)

export const SettingsPage = () => (
  <ResourcePage table="platform_settings" title="Platform Settings" subtitle="Key/value settings. Values are JSON (e.g. true, 5, or &quot;text&quot;)." pk="key" order="key" ascending createLabel="New setting" canDelete
    columns={[{ header: 'Key', accessorKey: 'key', cell: ({ getValue }) => <code>{getValue()}</code> }, { header: 'Value', accessorKey: 'value', cell: ({ getValue }) => <code>{JSON.stringify(getValue())}</code> }, { header: 'Updated', accessorKey: 'updated_at', cell: ({ getValue }) => dateTimeFmt(getValue()) }]}
    fields={[{ name: 'key', label: 'Key', createOnly: true, required: true }, { name: 'value', label: 'Value (JSON)', type: 'json', rows: 3 }]} />
)
