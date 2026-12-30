import { useEffect, useState } from 'react'
import Icon from '../components/Icon.jsx'
import { listCustomers, removeCustomer, saveCustomer } from '../services/commerce-api.js'

const emptyCustomer = { name: '', document: '', email: '', phone: '', postalCode: '', street: '', addressNumber: '', complement: '', district: '', city: '', state: '' }

function CustomersPage() {
  const [customers, setCustomers] = useState([])
  const [form, setForm] = useState(emptyCustomer)
  const [editingId, setEditingId] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [reload, setReload] = useState(0)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    let active = true
    listCustomers()
      .then((items) => { if (active) setCustomers(items) })
      .catch((requestError) => { if (active) setError(requestError.message || 'Não foi possível carregar os clientes.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [reload])

  function startCreate() {
    setEditingId(null)
    setForm(emptyCustomer)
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
    try {
      await saveCustomer(form, editingId)
      setSuccess(editingId ? 'Cliente atualizado.' : 'Cliente cadastrado.')
      setFormOpen(false)
      setForm(emptyCustomer)
      setEditingId(null)
      setReload((value) => value + 1)
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível salvar o cliente.')
    } finally {
      setSaving(false)
    }
  }

  async function archiveCustomer(customer) {
    if (!window.confirm(`Arquivar o cliente "${customer.name}"?`)) return
    try {
      await removeCustomer(customer.id)
      setSuccess('Cliente arquivado.')
      setReload((value) => value + 1)
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível arquivar o cliente.')
    }
  }

  function startEdit(customer) {
    setEditingId(customer.id)
    setForm({
      name: customer.name, document: customer.document, email: customer.email, phone: customer.phone,
      postalCode: customer.postalCode, street: customer.street, addressNumber: customer.addressNumber,
      complement: customer.complement, district: customer.district, city: customer.city, state: customer.state,
    })
    setError('')
    setSuccess('')
    setFormOpen(true)
  }

  return (
    <div className="module-page data-page">
      <section className="module-page-heading"><div><div className="eyebrow"><span className="live-dot" /> CADASTROS DA EMPRESA</div><h1>Clientes</h1><p>Cadastre dados de contato e endereço dos clientes.</p></div><button type="button" className="primary-button" onClick={startCreate}><Icon name="plus" size={17} /> Novo cliente</button></section>
      {error && <p className="page-error" role="alert">{error}</p>}
      {success && <p className="page-success" role="status">{success}</p>}
      {formOpen && (
        <section className="panel product-form-panel" aria-labelledby="customer-form-title">
          <div className="panel-heading panel-heading--compact"><div><h2 id="customer-form-title">{editingId ? 'Editar cliente' : 'Novo cliente'}</h2><p>CPF ou CNPJ devem conter os dígitos válidos da pessoa.</p></div><button type="button" className="icon-button" aria-label="Fechar formulário" onClick={() => setFormOpen(false)}><Icon name="close" size={18} /></button></div>
          <form className="product-form" onSubmit={handleSubmit}>
            <label className="form-field product-field-wide"><span>Nome *</span><input name="name" required maxLength="120" value={form.name} onChange={updateForm} /></label>
            <label className="form-field"><span>CPF/CNPJ</span><input name="document" maxLength="18" value={form.document} onChange={updateForm} /></label>
            <label className="form-field"><span>E-mail</span><input name="email" type="email" maxLength="160" value={form.email} onChange={updateForm} /></label>
            <label className="form-field"><span>Telefone</span><input name="phone" maxLength="32" value={form.phone} onChange={updateForm} /></label>
            <label className="form-field"><span>CEP</span><input name="postalCode" maxLength="9" value={form.postalCode} onChange={updateForm} /></label>
            <label className="form-field product-field-wide"><span>Logradouro</span><input name="street" maxLength="120" value={form.street} onChange={updateForm} /></label>
            <label className="form-field"><span>Número</span><input name="addressNumber" maxLength="20" value={form.addressNumber} onChange={updateForm} /></label>
            <label className="form-field"><span>Complemento</span><input name="complement" maxLength="80" value={form.complement} onChange={updateForm} /></label>
            <label className="form-field"><span>Bairro</span><input name="district" maxLength="80" value={form.district} onChange={updateForm} /></label>
            <label className="form-field"><span>Cidade</span><input name="city" maxLength="80" value={form.city} onChange={updateForm} /></label>
            <label className="form-field"><span>UF</span><input name="state" maxLength="2" value={form.state} onChange={updateForm} /></label>
            <div className="product-form-actions"><button type="button" className="secondary-button" onClick={() => setFormOpen(false)}>Cancelar</button><button type="submit" className="primary-button" disabled={saving}>{saving ? 'Salvando…' : 'Salvar cliente'}</button></div>
          </form>
        </section>
      )}
      <section className="panel product-list-panel"><div className="panel-heading panel-heading--compact"><div><h2>Cadastro ativo</h2><p>{customers.length} clientes</p></div></div>
        {loading ? <p className="empty-inline">Carregando clientes…</p> : customers.length === 0 ? (
          <div className="empty-state"><strong>Nenhum cliente cadastrado</strong><p>Cadastre um cliente para associar vendas e dados fiscais.</p></div>
        ) : (
          <div className="table-scroll"><table className="seller-table"><thead><tr><th>CLIENTE</th><th>CPF/CNPJ</th><th>CONTATO</th><th>CIDADE/UF</th><th>AÇÕES</th></tr></thead><tbody>{customers.map((customer) => (
            <tr key={customer.id}><td>{customer.name}</td><td>{customer.document || '—'}</td><td>{customer.email || customer.phone || '—'}</td><td>{[customer.city, customer.state].filter(Boolean).join('/') || '—'}</td><td><span className="product-row-actions"><button type="button" className="small-action-button" onClick={() => startEdit(customer)}>Editar</button><button type="button" className="small-action-button small-action-button--danger" onClick={() => archiveCustomer(customer)}>Arquivar</button></span></td></tr>
          ))}</tbody></table></div>
        )}
      </section>
    </div>
  )
}

export default CustomersPage
