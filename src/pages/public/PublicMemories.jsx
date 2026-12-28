import { Link, useParams } from 'react-router-dom'
import GuestbookPanel from '@/components/invitation/GuestbookPanel'
import { Page, Spin, Unavailable, usePublicWedding } from './PublicShell'

/** Standalone memories page (kept for older links); the invitation itself uses a popup. */
export default function PublicMemories() {
  const { slug } = useParams()
  const { loading, data, error } = usePublicWedding(slug)
  if (loading) return <Spin />
  if (!data) return <Unavailable error={error} />
  return (
    <Page title={`Memories · ${data.couple_name}`}>
      <div className="mx-auto max-w-lg px-5 py-12">
        <h1 className="text-center font-display text-4xl font-semibold text-forest">Memories</h1>
        <p className="mt-1 text-center text-forest/70">{data.couple_name}</p>
        <div className="mt-6 rounded-2xl border border-line bg-warm p-6 text-forest"><GuestbookPanel slug={slug} data={data} /></div>
        <p className="mt-8 text-center"><Link to={`/w/${slug}`} className="text-sm text-forest/70 underline">Back to the invitation</Link></p>
      </div>
    </Page>
  )
}
