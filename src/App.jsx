import { Suspense, lazy } from 'react'
import { Routes, Route } from 'react-router-dom'
import Home from './pages/Home'
import ProtectedRoute from './components/ProtectedRoute'
import PublicOrderRoute from './components/PublicOrderRoute'
import ScrollToTop from './components/ScrollToTop'
import StaffRoute from './components/StaffRoute'
import AdminRoute from './components/AdminRoute'
import CourierRoute from './components/CourierRoute'
import NotaryRoute from './components/NotaryRoute'

// Lazy-loaded: everything behind a login wall. Keeping these out of the
// main bundle means public marketing pages (the ones search engines and
// first-time visitors hit) load faster.
const Services = lazy(() => import('./pages/Services'))
const HowItWorks = lazy(() => import('./pages/HowItWorks'))
const Contact = lazy(() => import('./pages/Contact'))
const Login = lazy(() => import('./pages/Login'))
const Signup = lazy(() => import('./pages/Signup'))
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'))
const ResetPassword = lazy(() => import('./pages/ResetPassword'))
const InstallApp = lazy(() => import('./pages/InstallApp'))
const Guide = lazy(() => import('./pages/Guide'))
const CountryPage = lazy(() => import('./pages/CountryPage'))
const Countries = lazy(() => import('./pages/Countries'))
const Pricing = lazy(() => import('./pages/Pricing'))
const About = lazy(() => import('./pages/About'))
const Privacy = lazy(() => import('./pages/Privacy'))
const Terms = lazy(() => import('./pages/Terms'))
const Portal = lazy(() => import('./pages/Portal'))
const Account = lazy(() => import('./pages/Account'))
const NewOrder = lazy(() => import('./pages/NewOrder'))
const OrderDetail = lazy(() => import('./pages/OrderDetail'))
const Receipt = lazy(() => import('./pages/Receipt'))
const StaffDashboard = lazy(() => import('./pages/StaffDashboard'))
const NotFound = lazy(() => import('./pages/NotFound'))
const OrderStatus = lazy(() => import('./pages/OrderStatus'))
const StaffHome = lazy(() => import('./pages/StaffHome'))
const StaffAlerts = lazy(() => import('./pages/StaffAlerts'))
const StaffOrderDetail = lazy(() => import('./pages/StaffOrderDetail'))
const BlogList = lazy(() => import('./pages/BlogList'))
const BlogPost = lazy(() => import('./pages/BlogPost'))
const StaffBlogList = lazy(() => import('./pages/StaffBlogList'))
const StaffBlogEditor = lazy(() => import('./pages/StaffBlogEditor'))
const CourierService = lazy(() => import('./pages/CourierService'))
const CourierTrack = lazy(() => import('./pages/CourierTrack'))
const ServiceLocation = lazy(() => import('./pages/ServiceLocation'))
const CourierArea = lazy(() => import('./pages/CourierArea'))
const StaffCourierRequests = lazy(() => import('./pages/StaffCourierRequests'))
const Courier = lazy(() => import('./pages/Courier'))
const ServiceArea = lazy(() => import('./pages/ServiceArea'))
const OnlineNotary = lazy(() => import('./pages/OnlineNotary'))
const RonTrack = lazy(() => import('./pages/RonTrack'))
const NotaryDashboard = lazy(() => import('./pages/NotaryDashboard'))
const StaffTeam = lazy(() => import('./pages/StaffTeam'))
const StaffAnalytics = lazy(() => import('./pages/StaffAnalytics'))
const StaffTeamMember = lazy(() => import('./pages/StaffTeamMember'))
const StaffEmbassyFees = lazy(() => import('./pages/StaffEmbassyFees'))
const StaffSosFees = lazy(() => import('./pages/StaffSosFees'))
const StaffShippingFees = lazy(() => import('./pages/StaffShippingFees'))
const StaffSubscriberDetail = lazy(() => import('./pages/StaffSubscriberDetail'))

function PageFallback() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <span className="font-mono text-sm text-[var(--slate)]">Loading…</span>
    </div>
  )
}

export default function App() {
  return (
    <Suspense fallback={<PageFallback />}>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/services" element={<Services />} />
        <Route path="/how-it-works" element={<HowItWorks />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/blog" element={<BlogList />} />
        <Route path="/blog/:slug" element={<BlogPost />} />
        <Route path="/app" element={<InstallApp />} />
        <Route path="/guide" element={<Guide />} />
        <Route path="/pricing" element={<Pricing />} />
        <Route path="/about" element={<About />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/countries" element={<Countries />} />
        <Route path="/countries/:slug" element={<CountryPage />} />
        <Route path="/courier-service" element={<CourierService />} />
        <Route path="/track/:token" element={<CourierTrack />} />
        <Route path="/online-notary" element={<OnlineNotary />} />
        <Route path="/areas/:slug" element={<ServiceArea />} />
        <Route path="/courier/:slug" element={<CourierArea />} />
        <Route path="/online-notary/:slug" element={<ServiceLocation kind="ron" />} />
        <Route path="/embassy-legalization/:slug" element={<ServiceLocation kind="legalization" />} />
        <Route path="/ron/:token" element={<RonTrack />} />
        <Route
          path="/notary"
          element={
            <NotaryRoute>
              <NotaryDashboard />
            </NotaryRoute>
          }
        />
        <Route
          path="/staff/alerts"
          element={
            <AdminRoute>
              <StaffAlerts />
            </AdminRoute>
          }
        />
        <Route
          path="/staff/courier-requests"
          element={
            <AdminRoute>
              <StaffCourierRequests />
            </AdminRoute>
          }
        />
        <Route
          path="/staff/blog"
          element={
            <AdminRoute>
              <StaffBlogList />
            </AdminRoute>
          }
        />
        <Route
          path="/staff/blog/:id"
          element={
            <AdminRoute>
              <StaffBlogEditor />
            </AdminRoute>
          }
        />
        <Route
          path="/staff/team/:id"
          element={
            <AdminRoute>
              <StaffTeamMember />
            </AdminRoute>
          }
        />
        <Route
          path="/staff/reports"
          element={
            <AdminRoute>
              <StaffAnalytics />
            </AdminRoute>
          }
        />
        <Route
          path="/staff/team"
          element={
            <AdminRoute>
              <StaffTeam />
            </AdminRoute>
          }
        />
        <Route
          path="/staff/embassy-fees"
          element={
            <AdminRoute>
              <StaffEmbassyFees />
            </AdminRoute>
          }
        />
        <Route
          path="/staff/sos-fees"
          element={
            <AdminRoute>
              <StaffSosFees />
            </AdminRoute>
          }
        />
        <Route
          path="/staff/shipping-fees"
          element={
            <AdminRoute>
              <StaffShippingFees />
            </AdminRoute>
          }
        />
        <Route
          path="/staff/subscribers/:id"
          element={
            <AdminRoute>
              <StaffSubscriberDetail />
            </AdminRoute>
          }
        />
        <Route
          path="/staff"
          element={
            <StaffRoute>
              <StaffHome />
            </StaffRoute>
          }
        />
        <Route
          path="/staff/orders"
          element={
            <StaffRoute>
              <StaffDashboard />
            </StaffRoute>
          }
        />
        <Route
          path="/staff/orders/:id"
          element={
            <StaffRoute>
              <StaffOrderDetail />
            </StaffRoute>
          }
        />
        <Route
          path="/courier"
          element={
            <CourierRoute>
              <Courier />
            </CourierRoute>
          }
        />
        <Route path="/order-status" element={<OrderStatus />} />
        <Route path="/order-status/:token" element={<OrderStatus />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route
          path="/portal"
          element={
            <ProtectedRoute customerOnly>
              <Portal />
            </ProtectedRoute>
          }
        />
        <Route
          path="/account"
          element={
            <ProtectedRoute>
              <Account />
            </ProtectedRoute>
          }
        />
        <Route
          path="/portal/new"
          element={
            <PublicOrderRoute>
              <NewOrder />
            </PublicOrderRoute>
          }
        />
        <Route
          path="/portal/orders/:id"
          element={
            <ProtectedRoute customerOnly>
              <OrderDetail />
            </ProtectedRoute>
          }
        />
        <Route
          path="/portal/orders/:id/receipt"
          element={
            <ProtectedRoute customerOnly>
              <Receipt />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  )
}
