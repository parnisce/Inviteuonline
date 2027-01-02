import NotFound from '@/pages/NotFound'
import About from '@/pages/About'
import { Suspense, lazy } from 'react'
import { BrowserRouter, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import Home from '@/pages/Home'
import PricingPage from '@/pages/PricingPage'
import TemplatesPage from '@/pages/TemplatesPage'
import TemplateDemo from '@/pages/TemplateDemo'
import LegalPage from '@/pages/LegalPage'
import Login from '@/pages/Login'
import Register from '@/pages/Register'
import ResetPassword from '@/pages/ResetPassword'
import ForgotPassword from '@/pages/ForgotPassword'
import AuthCallback from '@/pages/AuthCallback'
import RequireRole from '@/components/RequireRole'

const AdminLayout = lazy(() => import('@/admin/AdminLayout'))
const Overview = lazy(() => import('@/admin/pages/Overview'))
const AiAdmin = lazy(() => import('@/admin/pages/AiAdmin'))
const Clients = lazy(() => import('@/admin/pages/Clients'))
const ClientDetail = lazy(() => import('@/admin/pages/ClientDetail'))
const Weddings = lazy(() => import('@/admin/pages/Weddings'))
const WeddingDetail = lazy(() => import('@/admin/pages/WeddingDetail'))
const Subscriptions = lazy(() => import('@/admin/pages/Subscriptions'))
const Payments = lazy(() => import('@/admin/pages/Payments'))
const Analytics = lazy(() => import('@/admin/pages/Analytics'))
const ActivityLogs = lazy(() => import('@/admin/pages/ActivityLogs'))
const Storage = lazy(() => import('@/admin/pages/Storage'))
const SystemCheck = lazy(() => import('@/admin/pages/SystemCheck'))
const Users = lazy(() => import('@/admin/pages/Users'))
const AdminLogin = lazy(() => import('@/pages/AdminLogin'))
const Contact = lazy(() => import('@/pages/Contact'))
const named = (n) => lazy(() => import('@/admin/pages/Resources').then((m) => ({ default: m[n] })))
const PlansPage = named('PlansPage'), TemplatesPage2 = named('TemplatesPage'), FeaturesPage = named('FeaturesPage'), PromosPage = named('PromosPage'), AnnouncementsPage = named('AnnouncementsPage'), SupportPage = named('SupportPage'), InquiriesPage = named('InquiriesPage'), SettingsPage = named('SettingsPage')

const WeddingProvider = lazy(() => import('@/app/WeddingContext').then((m) => ({ default: m.WeddingProvider })))
const AppLayout = lazy(() => import('@/app/AppLayout'))
const ap = (n) => lazy(() => import(`@/app/pages/${n}.jsx`))
const Onboarding = ap('Onboarding'), AiCenter = ap('AiCenter'), AppOverview = ap('Overview'), Checklist = ap('Checklist'), Budget = ap('Budget'), Guests = ap('Guests'), Invitations = ap('Invitations'), Seating = ap('Seating'), Vendors = ap('Vendors'), Timeline = ap('Timeline'), Memories = ap('Memories'), WebsiteSettings = ap('WebsiteSettings'), Team = ap('Team'), Subscription = ap('Subscription'), AccountSettings = ap('AccountSettings')

const pub = (n) => lazy(() => import(`@/pages/public/${n}.jsx`))
const PublicInvitation = pub('PublicInvitation'), PublicRsvp = pub('PublicRsvp'), GuestPass = pub('GuestPass'), PublicMemories = pub('PublicMemories')

const Coordinator = lazy(() => import('@/pages/Coordinator'))
const CheckIn = lazy(() => import('@/pages/CheckIn'))

// Scroll to /#section anchors after route changes, otherwise to top.
function ScrollManager() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) setTimeout(() => document.querySelector(hash)?.scrollIntoView(), 50)
    else window.scrollTo(0, 0)
  }, [pathname, hash])
  return null
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollManager />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/pricing" element={<PricingPage />} />
        <Route path="/templates" element={<TemplatesPage />} />
        <Route path="/templates/preview/:id" element={<TemplateDemo />} />
        <Route path="/about" element={<About />} />
        <Route path="/contact" element={<Suspense fallback={null}><Contact /></Suspense>} />
        <Route path="/admin/login" element={<Suspense fallback={null}><AdminLogin /></Suspense>} />
        <Route path="/terms" element={<LegalPage kind="terms" />} />
        <Route path="/privacy" element={<LegalPage kind="privacy" />} />
        <Route path="/w/:slug" element={<Suspense fallback={null}><PublicInvitation /></Suspense>} />
        <Route path="/w/:slug/rsvp" element={<Suspense fallback={null}><PublicRsvp /></Suspense>} />
        <Route path="/w/:slug/guest-pass/:token" element={<Suspense fallback={null}><GuestPass /></Suspense>} />
        <Route path="/w/:slug/memories" element={<Suspense fallback={null}><PublicMemories /></Suspense>} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/auth/callback" element={<AuthCallback />} />
        <Route path="/go" element={<AuthCallback />} />
        <Route path="/admin" element={<RequireRole allow={['super_admin']}><Suspense fallback={null}><AdminLayout /></Suspense></RequireRole>}>
          <Route index element={<Overview />} />
          <Route path="users" element={<Users />} />
          <Route path="clients" element={<Clients />} />
          <Route path="clients/:id" element={<ClientDetail />} />
          <Route path="weddings" element={<Weddings />} />
          <Route path="weddings/:id" element={<WeddingDetail />} />
          <Route path="subscriptions" element={<Subscriptions />} />
          <Route path="payments" element={<Payments />} />
          <Route path="plans" element={<PlansPage />} />
          <Route path="templates" element={<TemplatesPage2 />} />
          <Route path="features" element={<FeaturesPage />} />
          <Route path="promotions" element={<PromosPage />} />
          <Route path="announcements" element={<AnnouncementsPage />} />
          <Route path="inquiries" element={<InquiriesPage />} />
          <Route path="support" element={<SupportPage />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="ai" element={<AiAdmin />} />
          <Route path="activity-logs" element={<ActivityLogs />} />
          <Route path="storage" element={<Storage />} />
          <Route path="system" element={<SystemCheck />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
        <Route path="/app" element={<RequireRole allow={['couple_owner', 'couple_member']}><Suspense fallback={null}><WeddingProvider><Outlet /></WeddingProvider></Suspense></RequireRole>}>
          <Route path="onboarding" element={<Onboarding />} />
          <Route element={<AppLayout />}>
            <Route index element={<AppOverview />} />
            <Route path="checklist" element={<Checklist />} />
            <Route path="budget" element={<Budget />} />
            <Route path="guests" element={<Guests />} />
            <Route path="invitations" element={<Invitations />} />
            <Route path="seating" element={<Seating />} />
            <Route path="ai" element={<AiCenter />} />
            <Route path="vendors" element={<Vendors />} />
            <Route path="timeline" element={<Timeline />} />
            <Route path="memories" element={<Memories />} />
            <Route path="website" element={<WebsiteSettings />} />
            <Route path="team" element={<Team />} />
            <Route path="subscription" element={<Subscription />} />
            <Route path="settings" element={<AccountSettings />} />
          </Route>
        </Route>
        <Route path="/coordinator/*" element={<RequireRole allow={['coordinator']}><Suspense fallback={null}><Coordinator /></Suspense></RequireRole>} />
        <Route path="/checkin/*" element={<RequireRole allow={['checkin_staff', 'coordinator', 'couple_owner', 'couple_member']}><Suspense fallback={null}><CheckIn /></Suspense></RequireRole>} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  )
}
