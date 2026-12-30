import { useState } from 'react'
import Icon from './Icon.jsx'

const navigation = [
  {
    label: 'VISÃO GERAL',
    items: [{ label: 'Dashboard', icon: 'dashboard' }],
  },
  {
    label: 'OPERAÇÃO',
    items: [
      { label: 'Frente de Caixa', icon: 'pos', badge: 'PDV' },
      { label: 'Produtos', icon: 'box' },
      { label: 'Estoque', icon: 'inventory' },
      { label: 'Categorias', icon: 'tag' },
      { label: 'Clientes', icon: 'users' },
      { label: 'Fornecedores', icon: 'truck' },
      { label: 'Compras', icon: 'cart' },
      { label: 'Vendas', icon: 'receipt' },
    ],
  },
  {
    label: 'GESTÃO',
    items: [
      { label: 'Financeiro', icon: 'wallet' },
      { label: 'Relatórios', icon: 'report' },
      { label: 'Usuários', icon: 'users' },
      { label: 'Configurações', icon: 'settings' },
    ],
  },
]

function Sidebar({ activePage, onNavigate, user, onSignOut, collapsed, mobileOpen, onClose }) {
  const [signOutError, setSignOutError] = useState('')
  const initials = user.name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
  const organizationInitial = user.organizationName?.trim()?.[0]?.toUpperCase() || 'E'

  async function handleSignOut() {
    setSignOutError('')
    try {
      await onSignOut()
    } catch (error) {
      setSignOutError(error.message || 'Não foi possível encerrar a sessão.')
    }
  }

  return (
    <>
      {mobileOpen && <button className="sidebar-backdrop" aria-label="Fechar menu" onClick={onClose} />}
      <aside className={`sidebar${collapsed ? ' sidebar--collapsed' : ''}${mobileOpen ? ' sidebar--mobile-open' : ''}`}>
        <a
          className="brand"
          href="#dashboard"
          aria-label="SYSTEM S.A. Dashboard"
          onClick={(event) => {
            event.preventDefault()
            onNavigate('Dashboard')
            onClose()
          }}
        >
          <span className="brand-mark"><span /></span>
          <span className="brand-copy">
            <strong>SYSTEM<span> S.A.</span></strong>
            <small>GESTÃO COMERCIAL</small>
          </span>
        </a>

        <div className="sidebar-store">
          <span className="store-avatar">{organizationInitial}</span>
          <span className="store-copy"><strong>{user.organizationName || 'Empresa'}</strong><small>Conta empresarial</small></span>
        </div>

        <nav className="side-nav" aria-label="Navegação principal">
          {navigation.map((group) => (
            <div className="nav-group" key={group.label}>
              <p className="nav-heading">{group.label}</p>
              {group.items.map((item) => (
                <button
                  type="button"
                  className={`nav-item${activePage === item.label ? ' nav-item--active' : ''}`}
                  key={item.label}
                  title={collapsed ? item.label : undefined}
                  aria-current={activePage === item.label ? 'page' : undefined}
                  onClick={() => {
                    onNavigate(item.label)
                    onClose()
                  }}
                >
                  <Icon name={item.icon} size={19} />
                  <span className="nav-label">{item.label}</span>
                  {item.badge && <span className={`nav-badge${item.badge === '12' ? ' nav-badge--alert' : ''}`}>{item.badge}</span>}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="help-card">
            <div className="help-icon"><Icon name="alert" size={17} /></div>
            <div className="help-copy"><strong>Central de ajuda</strong><span>Disponível em breve</span></div>
          </div>
          {signOutError && <p className="sidebar-action-error" role="alert">{signOutError}</p>}
          <div className="profile-row">
            <span className="profile-avatar">{initials}</span>
            <span className="profile-copy"><strong>{user.name}</strong><small>{user.role}</small></span>
            <button type="button" className="logout-button" onClick={handleSignOut} aria-label="Sair da conta" title="Sair">
              <Icon name="logout" size={17} />
            </button>
          </div>
        </div>
      </aside>
    </>
  )
}

export default Sidebar
