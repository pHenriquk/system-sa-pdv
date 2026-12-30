import { useEffect, useState } from 'react'
import Icon from '../components/Icon.jsx'
import { listCategories, removeCategory, saveCategory } from '../services/commerce-api.js'

const emptyCategory = { name: '' }

function CategoriesPage() {
  const [categories, setCategories] = useState([])
  const [form, setForm] = useState(emptyCategory)
  const [editingId, setEditingId] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [reload, setReload] = useState(0)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    let active = true
    listCategories()
      .then((items) => { if (active) setCategories(items) })
      .catch((requestError) => { if (active) setError(requestError.message || 'Não foi possível carregar as categorias.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [reload])

  function startCreate() {
    setEditingId(null)
    setForm(emptyCategory)
    setError('')
    setSuccess('')
    setFormOpen(true)
  }

  async function submitCategory(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await saveCategory(form, editingId)
      setSuccess(editingId ? 'Categoria atualizada.' : 'Categoria cadastrada.')
      setFormOpen(false)
      setForm(emptyCategory)
      setEditingId(null)
      setReload((value) => value + 1)
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível salvar a categoria.')
    } finally {
      setSaving(false)
    }
  }

  async function archiveCategory(category) {
    if (!window.confirm(`Arquivar a categoria "${category.name}"?`)) return
    try {
      await removeCategory(category.id)
      setSuccess('Categoria arquivada.')
      setReload((value) => value + 1)
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível arquivar a categoria.')
    }
  }

  return (
    <div className="module-page data-page">
      <section className="module-page-heading">
        <div><div className="eyebrow"><span className="live-dot" /> CADASTROS DA EMPRESA</div><h1>Categorias</h1><p>Organize os produtos por grupos comerciais.</p></div>
        <button type="button" className="primary-button" onClick={startCreate}><Icon name="plus" size={17} /> Nova categoria</button>
      </section>
      {error && <p className="page-error" role="alert">{error}</p>}
      {success && <p className="page-success" role="status">{success}</p>}
      {formOpen && (
        <section className="panel product-form-panel" aria-labelledby="category-form-title">
          <div className="panel-heading panel-heading--compact"><div><h2 id="category-form-title">{editingId ? 'Editar categoria' : 'Nova categoria'}</h2><p>O nome deve ser único nesta empresa.</p></div></div>
          <form className="product-form" onSubmit={submitCategory}>
            <label className="form-field product-field-wide"><span>Nome *</span><input required maxLength="80" value={form.name} onChange={(event) => setForm({ name: event.target.value })} /></label>
            <div className="product-form-actions"><button type="button" className="secondary-button" onClick={() => setFormOpen(false)}>Cancelar</button><button type="submit" className="primary-button" disabled={saving}>{saving ? 'Salvando…' : 'Salvar categoria'}</button></div>
          </form>
        </section>
      )}
      <section className="panel product-list-panel">
        <div className="panel-heading panel-heading--compact"><div><h2>Cadastro ativo</h2><p>{categories.length} categorias</p></div></div>
        {loading ? <p className="empty-inline">Carregando categorias…</p> : categories.length === 0 ? (
          <div className="empty-state"><strong>Nenhuma categoria cadastrada</strong><p>Cadastre categorias para organizar o catálogo.</p></div>
        ) : (
          <div className="table-scroll"><table className="seller-table"><thead><tr><th>CATEGORIA</th><th>AÇÕES</th></tr></thead><tbody>{categories.map((category) => (
            <tr key={category.id}><td>{category.name}</td><td><span className="product-row-actions"><button type="button" className="small-action-button" onClick={() => { setEditingId(category.id); setForm({ name: category.name }); setFormOpen(true) }}>Editar</button><button type="button" className="small-action-button small-action-button--danger" onClick={() => archiveCategory(category)}>Arquivar</button></span></td></tr>
          ))}</tbody></table></div>
        )}
      </section>
    </div>
  )
}

export default CategoriesPage
