import { useParams } from 'react-router-dom'
import InvitationView from '@/components/InvitationView'
import { mediaUrl } from '@/app/lib'
import { Page, Spin, Unavailable, usePublicWedding } from './PublicShell'

export default function PublicInvitation() {
  const { slug } = useParams()
  const { loading, data, error } = usePublicWedding(slug)
  if (loading) return <Spin />
  if (!data) return <Unavailable error={error} />
  return <Page title={`${data.couple_name} · Wedding invitation`}><div className="mx-auto max-w-xl shadow-xl"><InvitationView data={{ ...data, gallery: data.gallery }} mediaUrl={mediaUrl} /></div></Page>
}
