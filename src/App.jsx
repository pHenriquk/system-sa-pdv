import { useEffect, useState } from 'react'
import AppLayout from './layout/AppLayout.jsx'
import AuthPage from './pages/AuthPage.jsx'
import DashboardPage from './pages/DashboardPage.jsx'
import CategoriesPage from './pages/CategoriesPage.jsx'
import CustomersPage from './pages/CustomersPage.jsx'
import FinancialPage from './pages/FinancialPage.jsx'
import ModulePage from './pages/ModulePage.jsx'
import PosPage from './pages/PosPage.jsx'
import ReportsPage from './pages/ReportsPage.jsx'
import UsersPage from './pages/UsersPage.jsx'
import SettingsPage from './pages/SettingsPage.jsx'
import PurchasesPage from './pages/PurchasesPage.jsx'
import ProductsPage from './pages/ProductsPage.jsx'
import SalesPage from './pages/SalesPage.jsx'
import StockPage from './pages/StockPage.jsx'
import SuppliersPage from './pages/SuppliersPage.jsx'
import ContractPage from './pages/ContractPage.jsx'
import { getSession, login, logout, requestOrganization, requestPasswordReset, resetPassword } from './services/auth-api.js'
import './App.css'

function MainApp() {
  const [user, setUser] = useState(null)
  const [authStatus, setAuthStatus] = useState('loading')
  const [startupError, setStartupError] = useState('')
  const [activePage, setActivePage] = useState('Dashboard')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let active = true

    async function restoreSession() {
      try {
        const { user: currentUser } = await getSession()
        if (!active) return

        if (currentUser) {
          setUser(currentUser)
        }
        setAuthStatus('ready')
      } catch (error) {
        if (!active) return
        setStartupError(error.message || 'Não foi possível iniciar o sistema.')
        setAuthStatus('error')
      }
    }

    restoreSession()
    return () => {
      active = false
    }
  }, [retry])

  async function authenticate(credentials, mode) {
    if (mode === 'register') {
      await requestOrganization(credentials)
      const { user: account } = await login(credentials)
      setUser(account)
      setActivePage('Dashboard')
      return { user: account }
    }
    if (mode === 'reset-request') {
      return requestPasswordReset(credentials.email)
    }
    if (mode === 'reset') {
      return resetPassword(credentials.token, credentials.password)
    }

    const loginResult = await login(credentials)
    if (loginResult.mfaRequired) return loginResult
    setUser(loginResult.user)
    setActivePage('Dashboard')
  }

  async function handleSignOut() {
    await logout()
    setUser(null)
    setActivePage('Dashboard')
  }

  if (authStatus === 'loading') {
    return <main className="app-loading" role="status">Carregando o SYSTEM S.A.…</main>
  }

  if (authStatus === 'error') {
    return (
      <main className="auth-screen">
        <section className="auth-card" role="alert">
          <div className="auth-brand"><span className="brand-mark"><span /></span><span className="brand-copy"><strong>SYSTEM S.A.</strong><small>GESTÃO COMERCIAL</small></span></div>
          <h1>Não foi possível iniciar</h1>
          <p className="auth-error">{startupError}</p>
          <button type="button" className="auth-submit" onClick={() => {
            setStartupError('')
            setAuthStatus('loading')
            setRetry((value) => value + 1)
          }}>Tentar novamente</button>
        </section>
      </main>
    )
  }

  if (!user) {
    return <AuthPage onAuthenticate={authenticate} />
  }

  let page
  if (activePage === 'Dashboard') page = <DashboardPage user={user} />
  else if (activePage === 'Produtos') page = <ProductsPage />
  else if (activePage === 'Estoque') page = <StockPage />
  else if (activePage === 'Categorias') page = <CategoriesPage />
  else if (activePage === 'Clientes') page = <CustomersPage />
  else if (activePage === 'Financeiro') page = <FinancialPage />
  else if (activePage === 'Frente de Caixa') page = <PosPage onNavigate={setActivePage} />
  else if (activePage === 'Fornecedores') page = <SuppliersPage />
  else if (activePage === 'Compras') page = <PurchasesPage onNavigate={setActivePage} />
  else if (activePage === 'Vendas') page = <SalesPage />
  else if (activePage === 'Relatórios') page = <ReportsPage />
  else if (activePage === 'Usuários') page = <UsersPage />
  else if (activePage === 'Configurações') page = <SettingsPage />
  else if (activePage === 'Contrato') page = <ContractPage user={user} />
  else page = <ModulePage key={activePage} title={activePage} />

  return (
    <AppLayout
      activePage={activePage}
      onNavigate={setActivePage}
      user={user}
      onSignOut={handleSignOut}
    >
      {page}
    </AppLayout>
  )
}

function App() {
  return <MainApp />
}

export default App
