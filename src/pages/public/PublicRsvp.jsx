import { Link, useParams, useSearchParams } from 'react-router-dom'
import RsvpForm from '@/components/invitation/RsvpForm'
import { Page, Spin, Unavailable, usePublicWedding } from './PublicShell'

/** Standalone RSVP page. Personal links (/rsvp?g=token) and emails land here; the invitation itself uses a popup. */
export default function PublicRsvp() {
  const { slug } = useParams()
  const [params] = useSearchParams()
  const { loading, data, error } = usePublicWedding(slug)
  if (loading) return <Spin />
  if (!data) return <Unavailable error={error} />
  return (
    <Page title={`RSVP · ${data.couple_name}`}>
      <div className="mx-auto max-w-md px-5 py-12">
        <p className="text-center text-xs font-semibold uppercase tracking-[0.3em] text-gold">RSVP</p>
        <h1 className="mt-2 text-center font-display text-4xl font-semibold text-forest">{data.couple_name}</h1>
        <div className="mt-6 rounded-2xl border border-line bg-warm p-6 text-forest"><RsvpForm slug={slug} data={data} token={params.get('g') || ''} /></div>
        <p className="mt-6 text-center"><Link to={`/w/${slug}`} className="text-sm text-forest/70 underline">Back to the invitation</Link></p>
      </div>
    </Page>
  )
}
