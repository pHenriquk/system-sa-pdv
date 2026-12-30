import { useState } from 'react'
import Icon from '../components/Icon.jsx'
import { listPlatformOrganizations, reviewPlatformOrganization } from '../services/platform-api.js'
import { formatDate } from '../../js/utils/format.js'

function PlatformApprovalsPage() {
  const [token, setToken] = useState(() => sessionStorage.getItem('system_sa_platform_token') || '')
  const [authenticated, setAuthenticated] = useState(false)
  const [status, setStatus] = useState('pending')
  const [organizations, setOrganizations] = useState([])
  const [loading, setLoading] = useState(false)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  async function loadOrganizations(nextStatus = status, useToken = token) {
    if (!useToken) return
    setLoading(true)
    setError('')
    try {
      const data = await listPlatformOrganizations(useToken, nextStatus)
      setOrganizations(data.organizations)
      setAuthenticated(true)
    } catch (requestError) {
      setAuthenticated(false)
      setOrganizations([])
      setError(requestError.message || 'Não foi possível acessar o painel.')
    } finally {
      setLoading(false)
    }
  }

  async function handleLogin(event) {
    event.preventDefault()
    setError('')
    setSuccess('')
    sessionStorage.setItem('system_sa_platform_token', token)
    await loadOrganizations(status, token)
  }

  async function review(organization, decision) {
    const action = decision === 'active' ? 'aprovar' : 'rejeitar'
    if (!window.confirm(`Confirmar ${action} a empresa "${organization.name}"?`)) return
    setBusyId(organization.id)
    setError('')
    setSuccess('')
    try {
      await reviewPlatformOrganization(token, organization.id, decision)
      setSuccess(decision === 'active' ? 'Empresa aprovada com sucesso.' : 'Solicitação rejeitada.')
      await loadOrganizations(status, token)
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível revisar a solicitação.')
    } finally {
      setBusyId('')
    }
  }

  function logout() {
    sessionStorage.removeItem('system_sa_platform_token')
    setToken('')
    setAuthenticated(false)
    setOrganizations([])
  }

  if (!authenticated) {
    return (
      <main className="auth-screen">
        <section className="auth-card platform-login-card">
          <div className="auth-brand"><span className="brand-mark"><span /></span><span className="brand-copy"><strong>SYSTEM S.A.</strong><small>PAINEL DA PLATAFORMA</small></span></div>
          <h1>Acesso administrativo</h1>
          <p className="auth-intro">Informe o token de operador da plataforma.</p>
          <form className="auth-form" onSubmit={handleLogin}>
            <label className="form-field"><span>Token administrativo</span><input type="password" required value={token} onChange={(event) => setToken(event.target.value)} autoComplete="off" /></label>
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button className="auth-submit" type="submit" disabled={loading}><Icon name="dashboard" size={17} />{loading ? 'Validando…' : 'Entrar no painel'}</button>
          </form>
        </section>
      </main>
    )
  }

  return (
    <main className="platform-page">
      <header className="platform-header">
        <div className="auth-brand"><span className="brand-mark"><span /></span><span className="brand-copy"><strong>SYSTEM S.A.</strong><small>PAINEL DA PLATAFORMA</small></span></div>
        <button type="button" className="secondary-button" onClick={logout}>Encerrar acesso</button>
      </header>

      <section className="module-page-heading">
        <div><div className="eyebrow"><span className="live-dot" /> APROVAÇÃO DE EMPRESAS</div><h1>Solicitações</h1><p>Analise cadastros pendentes e controle o acesso à plataforma.</p></div>
      </section>

      <nav className="platform-tabs" aria-label="Filtrar solicitações">
        {['pending', 'active', 'rejected'].map((filter) => (
          <button type="button" key={filter} className={status === filter ? 'platform-tab platform-tab--active' : 'platform-tab'} onClick={() => { setStatus(filter); setSuccess(''); loadOrganizations(filter, token) }}>
            {filter === 'pending' ? 'Pendentes' : filter === 'active' ? 'Aprovadas' : 'Rejeitadas'}
          </button>
        ))}
      </nav>

      {error && <p className="page-error" role="alert">{error}</p>}
      {success && <p className="page-success" role="status">{success}</p>}

      <section className="panel product-list-panel">
        {loading ? <p className="empty-inline">Carregando solicitações…</p> : organizations.length === 0 ? (
          <div className="empty-state"><strong>Nenhuma solicitação nesta categoria</strong><p>Novos cadastros aparecerão aqui enquanto aguardarem análise.</p></div>
        ) : (
          <div className="table-scroll">
            <table className="seller-table">
              <thead><tr><th>EMPRESA</th><th>ADMINISTRADOR</th><th>E-MAIL</th><th>SOLICITAÇÃO</th><th>STATUS</th><th>AÇÃO</th></tr></thead>
              <tbody>{organizations.map((organization) => (
                <tr key={organization.id}>
                  <td>{organization.name}</td>
                  <td>{organization.administrator_name}</td>
                  <td>{organization.email}</td>
                  <td>{formatDate(organization.created_at, { day: '2-digit', month: '2-digit', year: 'numeric' })}</td>
                  <td><span className={`stock-status${organization.status === 'pending' ? ' stock-status--low' : ''}`}><i />{organization.status === 'pending' ? 'Pendente' : organization.status === 'active' ? 'Aprovada' : 'Rejeitada'}</span></td>
                  <td>{organization.status === 'pending' ? (
                    <div className="platform-actions">
                      <button type="button" className="small-action-button" disabled={busyId === organization.id} onClick={() => review(organization, 'active')}>Aprovar</button>
                      <button type="button" className="small-action-button platform-reject" disabled={busyId === organization.id} onClick={() => review(organization, 'rejected')}>Rejeitar</button>
                    </div>
                  ) : '—'}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  )
}

export default PlatformApprovalsPage
