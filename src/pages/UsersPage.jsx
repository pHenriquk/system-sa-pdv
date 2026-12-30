import { useEffect, useState } from 'react'
import Icon from '../components/Icon.jsx'
import { listOrganizationUsers, saveOrganizationUser } from '../services/commerce-api.js'
import { formatDate } from '../../js/utils/format.js'

const emptyUser = { name: '', email: '', password: '', role: 'Operador', status: 'active' }

function UsersPage() {
  const [users, setUsers] = useState([])
  const [form, setForm] = useState(emptyUser)
  const [editingId, setEditingId] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [reload, setReload] = useState(0)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    let active = true
    listOrganizationUsers()
      .then((items) => { if (active) setUsers(items) })
      .catch((requestError) => { if (active) setError(requestError.message || 'Não foi possível carregar os usuários.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [reload])

  function startCreate() {
    setEditingId(null)
    setForm(emptyUser)
    setError('')
    setSuccess('')
    setFormOpen(true)
  }

  function startEdit(user) {
    setEditingId(user.id)
    setForm({ name: user.name, email: user.email, password: '', role: user.role, status: user.status })
    setError('')
    setSuccess('')
    setFormOpen(true)
  }

  function updateForm(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      await saveOrganizationUser(form, editingId)
      setSuccess(editingId ? 'Usuário atualizado.' : 'Usuário criado com acesso ao sistema.')
      setFormOpen(false)
      setEditingId(null)
      setForm(emptyUser)
      setReload((value) => value + 1)
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível salvar o usuário.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="module-page data-page">
      <section className="module-page-heading">
        <div><div className="eyebrow"><span className="live-dot" /> CONTROLE DA EMPRESA</div><h1>Usuários</h1><p>Crie contas, senhas, perfis e acompanhe os vendedores.</p></div>
        <button type="button" className="primary-button" onClick={startCreate}><Icon name="plus" size={17} /> Novo usuário</button>
      </section>

      {error && <p className="page-error" role="alert">{error}</p>}
      {success && <p className="page-success" role="status">{success}</p>}

      {formOpen && (
        <section className="panel product-form-panel" aria-labelledby="user-form-title">
          <div className="panel-heading panel-heading--compact"><div><h2 id="user-form-title">{editingId ? 'Editar usuário' : 'Novo usuário'}</h2><p>{editingId ? 'Deixe a senha em branco para manter a atual.' : 'A senha será usada no login deste usuário.'}</p></div><button type="button" className="icon-button" aria-label="Fechar formulário" onClick={() => setFormOpen(false)}><Icon name="close" size={18} /></button></div>
          <form className="product-form" onSubmit={handleSubmit}>
            <label className="form-field product-field-wide"><span>Nome *</span><input name="name" required maxLength="80" value={form.name} onChange={updateForm} /></label>
            <label className="form-field"><span>E-mail *</span><input name="email" type="email" required maxLength="160" value={form.email} onChange={updateForm} /></label>
            <label className="form-field"><span>{editingId ? 'Nova senha' : 'Senha *'}</span><input name="password" type="password" minLength="8" required={!editingId} value={form.password} onChange={updateForm} placeholder={editingId ? 'Manter senha atual' : 'Mínimo 8 caracteres'} /></label>
            <label className="form-field"><span>Perfil *</span><select name="role" value={form.role} onChange={updateForm}><option value="Administrador">Administrador</option><option value="Operador">Operador</option></select></label>
            <label className="form-field"><span>Status *</span><select name="status" value={form.status} onChange={updateForm}><option value="active">Ativo</option><option value="disabled">Desativado</option></select></label>
            <div className="product-form-actions"><button type="button" className="secondary-button" onClick={() => setFormOpen(false)}>Cancelar</button><button type="submit" className="primary-button" disabled={saving}>{saving ? 'Salvando…' : 'Salvar usuário'}</button></div>
          </form>
        </section>
      )}

      <section className="panel product-list-panel">
        <div className="panel-heading panel-heading--compact"><div><h2>Equipe da empresa</h2><p>{users.length} usuários cadastrados</p></div></div>
        {loading ? <p className="empty-inline">Carregando usuários…</p> : users.length === 0 ? (
          <div className="empty-state"><strong>Nenhum usuário cadastrado</strong><p>Crie contas para vendedores e administradores.</p></div>
        ) : (
          <div className="table-scroll"><table className="seller-table"><thead><tr><th>USUÁRIO</th><th>E-MAIL</th><th>PERFIL</th><th>STATUS</th><th>CRIADO EM</th><th>AÇÃO</th></tr></thead><tbody>{users.map((user) => (
            <tr key={user.id}><td>{user.name}</td><td>{user.email}</td><td>{user.role}</td><td><span className={`stock-status${user.status !== 'active' ? ' stock-status--low' : ''}`}><i />{user.status === 'active' ? 'Ativo' : 'Desativado'}</span></td><td>{formatDate(user.createdAt, { day: '2-digit', month: '2-digit', year: 'numeric' })}</td><td><button type="button" className="small-action-button" onClick={() => startEdit(user)}>Editar</button></td></tr>
          ))}</tbody></table></div>
        )}
      </section>
    </div>
  )
}

export default UsersPage
