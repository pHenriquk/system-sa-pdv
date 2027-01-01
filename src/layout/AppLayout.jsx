import { useState } from 'react'
import Sidebar from '../components/Sidebar.jsx'
import Topbar from '../components/Topbar.jsx'

function AppLayout({ activePage, onNavigate, user, onSignOut, children }) {
  const [collapsed, setCollapsed] = useState(() => window.innerWidth <= 900)
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <div className={`app-shell${collapsed ? ' app-shell--collapsed' : ''}`}>
      <Sidebar
        activePage={activePage}
        onNavigate={onNavigate}
        user={user}
        onSignOut={onSignOut}
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
      />
      <div className="main-column">
        <Topbar
          activePage={activePage}
          onNavigate={onNavigate}
          collapsed={collapsed}
          onToggleSidebar={() => setCollapsed((value) => !value)}
          onOpenMobileMenu={() => setMobileOpen(true)}
        />
        <main className="main-content">{children}</main>
        <footer className="app-footer"><span>© {new Date().getFullYear()} SYSTEM S.A.</span><span>Gestão simples. Resultados melhores.</span><span className="footer-status"><i /> Sistema operacional</span></footer>
      </div>
    </div>
  )
}

export default AppLayout
