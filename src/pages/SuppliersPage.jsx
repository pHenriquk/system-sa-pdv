import { useEffect, useState } from 'react'
import Icon from '../components/Icon.jsx'
import { removeSupplier, saveSupplier, listSuppliers } from '../services/commerce-api.js'

const emptySupplier = {
  name: '',
  cnpj: '',
  stateRegistration: '',
  email: '',
  phone: '',
  postalCode: '',
  street: '',
  addressNumber: '',
  complement: '',
  district: '',
  city: '',
  state: '',
}

function SuppliersPage() {
  const [suppliers, setSuppliers] = useState([])
  const [form, setForm] = useState(emptySupplier)
  const [editingId, setEditingId] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [reload, setReload] = useState(0)
  const [pageError, setPageError] = useState('')
  const [formError, setFormError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    let active = true
    listSuppliers()
      .then((result) => {
        if (active) setSuppliers(result)
      })
      .catch((error) => {
        if (active) setPageError(error.message || 'Não foi possível carregar os fornecedores.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [reload])

  function startCreate() {
    setEditingId(null)
    setForm(emptySupplier)
    setFormError('')
    setSuccess('')
    setFormOpen(true)
  }

  function startEdit(supplier) {
    setEditingId(supplier.id)
    setForm({
      name: supplier.name,
      cnpj: supplier.cnpj,
      stateRegistration: supplier.stateRegistration,
      email: supplier.email,
      phone: supplier.phone,
      postalCode: supplier.postalCode,
      street: supplier.street,
      addressNumber: supplier.addressNumber,
      complement: supplier.complement,
      district: supplier.district,
      city: supplier.city,
      state: supplier.state,
    })
    setFormError('')
    setSuccess('')
    setFormOpen(true)
  }

  function updateForm(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }))
    setFormError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setFormError('')
    setPageError('')
    try {
      await saveSupplier(form, editingId)
      setFormOpen(false)
      setForm(emptySupplier)
      setEditingId(null)
      setSuccess(editingId ? 'Fornecedor atualizado.' : 'Fornecedor cadastrado.')
      setReload((value) => value + 1)
    } catch (error) {
      setFormError(error.message || 'Não foi possível salvar o fornecedor.')
    } finally {
      setSaving(false)
    }
  }

  async function handleArchive(supplier) {
    if (!window.confirm(`Arquivar o fornecedor "${supplier.name}"? Notas existentes serão preservadas.`)) return
    setPageError('')
    setSuccess('')
    try {
      await removeSupplier(supplier.id)
      setSuccess('Fornecedor arquivado.')
      setReload((value) => value + 1)
    } catch (error) {
      setPageError(error.message || 'Não foi possível arquivar o fornecedor.')
    }
  }

  return (
    <div className="module-page data-page">
      <section className="module-page-heading">
        <div>
          <div className="eyebrow"><span className="live-dot" /> CADASTROS DA EMPRESA</div>
          <h1>Fornecedores</h1>
          <p>Dados fiscais e endereços usados nas notas de compra.</p>
        </div>
        <button type="button" className="primary-button" onClick={startCreate}><Icon name="plus" size={17} /> Novo fornecedor</button>
      </section>

      {pageError && <p className="page-error" role="alert">{pageError}</p>}
      {success && <p className="page-success" role="status">{success}</p>}

      {formOpen && (
        <section className="panel product-form-panel" aria-labelledby="supplier-form-title">
          <div className="panel-heading panel-heading--compact">
            <div><h2 id="supplier-form-title">{editingId ? 'Editar fornecedor' : 'Novo fornecedor'}</h2><p>O CNPJ deve ser válido e único nesta empresa.</p></div>
            <button type="button" className="icon-button" aria-label="Fechar formulário" onClick={() => setFormOpen(false)}><Icon name="close" size={18} /></button>
          </div>
          <form className="product-form" onSubmit={handleSubmit}>
            <label className="form-field product-field-wide"><span>Razão social / nome *</span><input name="name" maxLength="120" required value={form.name} onChange={updateForm} /></label>
            <label className="form-field"><span>CNPJ *</span><input name="cnpj" inputMode="numeric" maxLength="24" required value={form.cnpj} onChange={updateForm} placeholder="00.000.000/0000-00" /></label>
            <label className="form-field"><span>Inscrição estadual</span><input name="stateRegistration" maxLength="32" value={form.stateRegistration} onChange={updateForm} /></label>
            <label className="form-field"><span>E-mail</span><input name="email" type="email" maxLength="160" value={form.email} onChange={updateForm} /></label>
            <label className="form-field"><span>Telefone</span><input name="phone" maxLength="32" value={form.phone} onChange={updateForm} /></label>
            <label className="form-field"><span>CEP</span><input name="postalCode" inputMode="numeric" maxLength="9" value={form.postalCode} onChange={updateForm} /></label>
            <label className="form-field product-field-wide"><span>Logradouro</span><input name="street" maxLength="120" value={form.street} onChange={updateForm} /></label>
            <label className="form-field"><span>Número</span><input name="addressNumber" maxLength="20" value={form.addressNumber} onChange={updateForm} /></label>
            <label className="form-field"><span>Complemento</span><input name="complement" maxLength="80" value={form.complement} onChange={updateForm} /></label>
            <label className="form-field"><span>Bairro</span><input name="district" maxLength="80" value={form.district} onChange={updateForm} /></label>
            <label className="form-field"><span>Cidade</span><input name="city" maxLength="80" value={form.city} onChange={updateForm} /></label>
            <label className="form-field"><span>UF</span><input name="state" maxLength="2" value={form.state} onChange={updateForm} /></label>
            {formError && <p className="page-error product-form-error" role="alert">{formError}</p>}
            <div className="product-form-actions">
              <button type="button" className="secondary-button" onClick={() => setFormOpen(false)}>Cancelar</button>
              <button type="submit" className="primary-button" disabled={saving}>{saving ? 'Salvando…' : 'Salvar fornecedor'}</button>
            </div>
          </form>
        </section>
      )}

      <section className="panel product-list-panel">
        <div className="panel-heading panel-heading--compact"><div><h2>Cadastro ativo</h2><p>{suppliers.length} fornecedores</p></div></div>
        {loading ? <p className="empty-inline">Carregando fornecedores…</p> : suppliers.length === 0 ? (
          <div className="empty-state"><strong>Nenhum fornecedor cadastrado</strong><p>Cadastre o fornecedor antes de lançar uma nota de compra.</p></div>
        ) : (
          <div className="table-scroll">
            <table className="seller-table">
              <thead><tr><th>FORNECEDOR</th><th>CNPJ</th><th>INSCRIÇÃO ESTADUAL</th><th>CONTATO</th><th>CIDADE/UF</th><th>AÇÕES</th></tr></thead>
              <tbody>
                {suppliers.map((supplier) => (
                  <tr key={supplier.id}>
                    <td>{supplier.name}</td>
                    <td>{supplier.cnpj}</td>
                    <td>{supplier.stateRegistration || '—'}</td>
                    <td>{supplier.email || supplier.phone || '—'}</td>
                    <td>{[supplier.city, supplier.state].filter(Boolean).join('/') || '—'}</td>
                    <td><span className="product-row-actions"><button type="button" className="small-action-button" onClick={() => startEdit(supplier)}>Editar</button><button type="button" className="small-action-button small-action-button--danger" onClick={() => handleArchive(supplier)}>Arquivar</button></span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

export default SuppliersPage