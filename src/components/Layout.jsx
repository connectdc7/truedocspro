import Navbar from './Navbar'
import Footer from './Footer'
import BouncingSeal from './BouncingSeal'

export default function Layout({ children }) {
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="skip-link">Skip to main content</a>
      <Navbar />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">{children}</main>
      <Footer />
      <BouncingSeal />
    </div>
  )
}
