import { useCallback, useEffect, useMemo, useState } from 'react'
import Icon from '../components/Icon.jsx'
import StatCard from '../components/StatCard.jsx'
import { findProducts, listProducts, removeProduct, saveProduct } from '../services/commerce-api.js'
import { formatMoney, formatQuantity, parseMoneyToCents } from '../../js/utils/format.js'

const emptyForm = {
  name: '',
  barcode: '',
  category: '',
  ncm: '',
  cost: '',
  price: '',
  stock: '0',
  minStock: '0',
}

function priceInput(cents) {
  return (cents / 100).toFixed(2).replace('.', ',')
}

function ProductsPage() {
  const [products, setProducts] = useState([])
  const [search, setSearch] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [editingVersion, setEditingVersion] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [formOpen, setFormOpen] = useState(false)
  const [formError, setFormError] = useState('')
  const [pageError, setPageError] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const loadProducts = useCallback(async () => {
    try {
      const currentProducts = await listProducts()
      setProducts(currentProducts)
      setPageError('')
    } catch (error) {
      setPageError(error.message || 'Não foi possível carregar os produtos.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    listProducts()
      .then((currentProducts) => {
        if (!active) return
        setProducts(currentProducts)
        setPageError('')
      })
      .catch((error) => {
        if (active) setPageError(error.message || 'Não foi possível carregar os produtos.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const filteredProducts = useMemo(
    () => findProducts(products, search),
    [products, search],
  )
  const productCountText = (count) => `${formatQuantity(count)} ${count === 1 ? 'produto' : 'produtos'}`
  const lowStockCount = products.filter((product) => product.stock <= product.minStock).length

  function startCreate() {
    setEditingId(null)
    setEditingVersion(null)
    setForm(emptyForm)
    setFormError('')
    setFormOpen(true)
  }

  function startEdit(product) {
    setEditingId(product.id)
    setEditingVersion(product.version)
    setForm({
      name: product.name,
      barcode: product.barcode,
      category: product.category,
      ncm: product.ncm || '',
      cost: priceInput(product.costCents),
      price: priceInput(product.priceCents),
      stock: String(product.stock),
      minStock: String(product.minStock),
    })
    setFormError('')
    setFormOpen(true)
  }

  function updateForm(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }))
    setFormError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const costCents = parseMoneyToCents(form.cost)
    const priceCents = parseMoneyToCents(form.price)
    if (costCents === null || priceCents === null) {
      setFormError('Informe preços válidos em reais, por exemplo 12,50.')
      return
    }

    setSaving(true)
    setFormError('')
    try {
      await saveProduct({
        name: form.name,
        barcode: form.barcode,
        category: form.category,
        ncm: form.ncm,
        costCents,
        priceCents,
        stock: Number(form.stock),
        minStock: Number(form.minStock),
        expectedVersion: editingVersion,
      }, editingId)
      setFormOpen(false)
      setForm(emptyForm)
      setEditingId(null)
      setEditingVersion(null)
      await loadProducts()
    } catch (error) {
      if (error.status === 409) {
        setFormOpen(false)
        setEditingId(null)
        setEditingVersion(null)
        await loadProducts()
        setPageError(error.message)
      } else {
        setFormError(error.message || 'Não foi possível salvar o produto.')
      }
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(product) {
    if (!window.confirm(`Excluir o produto "${product.name}"?`)) return

    setPageError('')
    try {
      await removeProduct(product.id)
      await loadProducts()
    } catch (error) {
      setPageError(error.message || 'Não foi possível excluir o produto.')
    }
  }

  return (
    <div className="module-page data-page">
      <section className="module-page-heading">
        <div>
          <div className="eyebrow"><span className="live-dot" /> CATÁLOGO DA EMPRESA</div>
          <h1>Produtos</h1>
          <p>Cadastre produtos para consulta e venda no PDV da sua empresa.</p>
        </div>
        <button type="button" className="primary-button" onClick={startCreate}>
          <Icon name="plus" size={17} /> Novo produto
        </button>
      </section>

      <div className="local-data-notice"><Icon name="inventory" size={15} /> O catálogo é centralizado e compartilhado entre os usuários da empresa.</div>

      <section className="metrics-grid product-metrics" aria-label="Resumo de produtos">
        <StatCard metric={{ label: 'Produtos cadastrados', value: formatQuantity(products.length), icon: 'box', note: 'Itens no catálogo da empresa' }} index={0} />
        <StatCard metric={{ label: 'Estoque baixo', value: formatQuantity(lowStockCount), icon: 'inventory', note: 'No mínimo ou abaixo do mínimo' }} index={3} />
      </section>

      {pageError && <p className="page-error" role="alert">{pageError}</p>}

      {formOpen && (
        <section className="panel product-form-panel" aria-labelledby="product-form-title">
          <div className="panel-heading panel-heading--compact">
            <div><h2 id="product-form-title">{editingId === null ? 'Novo produto' : 'Editar produto'}</h2><p>Os campos marcados com * são obrigatórios.</p></div>
            <button type="button" className="icon-button" aria-label="Fechar formulário" onClick={() => setFormOpen(false)}><Icon name="close" size={18} /></button>
          </div>
          <form className="product-form" onSubmit={handleSubmit}>
            <label className="form-field product-field-wide"><span>Nome do produto *</span><input name="name" maxLength="120" required value={form.name} onChange={updateForm} /></label>
            <label className="form-field"><span>Código de barras</span><input name="barcode" maxLength="64" inputMode="numeric" value={form.barcode} onChange={updateForm} /></label>
            <label className="form-field"><span>Categoria</span><input name="category" maxLength="80" value={form.category} onChange={updateForm} /></label>
            <label className="form-field"><span>NCM</span><input name="ncm" maxLength="8" inputMode="numeric" value={form.ncm} onChange={updateForm} placeholder="Ex.: 21069090" /></label>
            <label className="form-field"><span>Preço de custo (R$) *</span><input name="cost" inputMode="decimal" placeholder="0,00" required value={form.cost} onChange={updateForm} /></label>
            <label className="form-field"><span>Preço de venda (R$) *</span><input name="price" inputMode="decimal" placeholder="0,00" required value={form.price} onChange={updateForm} /></label>
            <label className="form-field"><span>Quantidade em estoque *</span><input name="stock" type="number" min="0" step="1" required value={form.stock} onChange={updateForm} /></label>
            <label className="form-field"><span>Estoque mínimo *</span><input name="minStock" type="number" min="0" step="1" required value={form.minStock} onChange={updateForm} /></label>
            {formError && <p className="page-error product-form-error" role="alert">{formError}</p>}
            <div className="product-form-actions">
              <button type="button" className="secondary-button" onClick={() => setFormOpen(false)}>Cancelar</button>
              <button type="submit" className="primary-button" disabled={saving}>{saving ? 'Salvando…' : 'Salvar produto'}</button>
            </div>
          </form>
        </section>
      )}

      <section className="panel product-list-panel">
        <div className="panel-heading panel-heading--compact">
          <div><h2>Catálogo</h2><p>{productCountText(filteredProducts.length)} de {productCountText(products.length)}</p></div>
          <label className="product-search"><Icon name="search" size={17} /><span className="sr-only">Pesquisar produtos</span><input type="search" placeholder="Nome, código ou categoria" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        </div>
        {loading ? <p className="empty-inline">Carregando produtos…</p> : filteredProducts.length === 0 ? (
          <div className="empty-state"><Icon name={search ? 'search' : 'box'} size={24} /><strong>{search ? 'Nenhum produto encontrado' : 'Seu catálogo está vazio'}</strong><p>{search ? 'Tente outra busca.' : 'Cadastre um produto para começar a usar o catálogo e o PDV.'}</p></div>
        ) : (
          <div className="table-scroll">
            <table className="seller-table products-table">
              <thead><tr><th>PRODUTO</th><th>CÓDIGO</th><th>NCM</th><th>CUSTO</th><th>PREÇO</th><th>ESTOQUE</th><th>MÍNIMO</th><th>AÇÕES</th></tr></thead>
              <tbody>
                {filteredProducts.map((product) => (
                  <tr key={product.id}>
                    <td><span className="product-name">{product.name}<small>{product.category || 'Sem categoria'}</small></span></td>
                    <td>{product.barcode || '—'}</td>
                    <td>{product.ncm || '—'}</td>
                    <td>{formatMoney(product.costCents)}</td>
                    <td className="seller-revenue">{formatMoney(product.priceCents)}</td>
                    <td><span className={`stock-status${product.stock <= product.minStock ? ' stock-status--low' : ''}`}><i />{formatQuantity(product.stock)}</span></td>
                    <td>{formatQuantity(product.minStock)}</td>
                    <td><span className="product-row-actions">
                      <button type="button" className="small-action-button" onClick={() => startEdit(product)}>Editar</button>
                      <button type="button" className="small-action-button small-action-button--danger" onClick={() => handleDelete(product)}>Excluir</button>
                    </span></td>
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

export default ProductsPage
