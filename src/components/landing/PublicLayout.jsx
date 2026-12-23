import Navbar from './Navbar'
import Footer from './Footer'

export default function PublicLayout({ children }) {
  return (<><Navbar /><main>{children}</main><Footer /></>)
}
