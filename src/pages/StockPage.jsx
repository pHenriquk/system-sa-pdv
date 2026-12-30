import { useEffect, useState } from 'react'
import Icon from '../components/Icon.jsx'
import StatCard from '../components/StatCard.jsx'
import {
  adjustStock,
  getStockData,
  removeStockAdjustment,
  updateStockAdjustment,
} from '../services/commerce-api.js'
import { formatDate, formatQuantity } from '../../js/utils/format.js'

const emptyAdjustment = {
  productId: '',
  direction: 'entry',
  quantity: '1',
  note: '',
}

const movementLabels = {
  opening: 'Estoque inicial',
  adjustment: 'Ajuste manual',
  purchase: 'Compra',
  sale: 'Venda',
  sale_cancel: 'Cancelamento de venda',
}

function StockPage() {
  const [products, setProducts] = useState([])
  const [movements, setMovements] = useState([])
  const [search, setSearch] = useState('')
  const [lowOnly, setLowOnly] = useState(false)
  const [form, setForm] = useState(emptyAdjustment)
  const [formOpen, setFormOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [reload, setReload] = useState(0)
  const [pageError, setPageError] = useState('')
  const [formError, setFormError] = useState('')
  const [success, setSuccess] = useState('')
  const [editingMovementId, setEditingMovementId] = useState(null)

  useEffect(() => {
    let active = true
    getStockData()
      .then((data) => {
        if (!active) return
        setProducts(data.products)
        setMovements(data.movements)
        setPageError('')
      })
      .catch((error) => {
        if (active) setPageError(error.message || 'Não foi possível carregar o estoque.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [reload])

  const lowStockCount = products.filter((product) => product.stock <= product.minStock).length
  const totalUnits = products.reduce((sum, product) => sum + product.stock, 0)
  const normalizedSearch = search.trim().toLocaleLowerCase('pt-BR')
  const visibleProducts = products.filter((product) => {
    const matchesSearch = [product.name, product.barcode, product.category]
      .filter(Boolean)
      .some((value) => value.toLocaleLowerCase('pt-BR').includes(normalizedSearch))
    return matchesSearch && (!lowOnly || product.stock <= product.minStock)
  })

  function openAdjustment(productId = '') {
    setEditingMovementId(null)
    setForm({ ...emptyAdjustment, productId })
    setFormError('')
    setPageError('')
    setSuccess('')
    setFormOpen(true)
  }

  function openMovementEdit(movement) {
    setEditingMovementId(movement.id)
    setForm({
      productId: movement.productId,
      direction: movement.quantityDelta > 0 ? 'entry' : 'exit',
      quantity: String(Math.abs(movement.quantityDelta)),
      note: movement.note,
    })
    setFormError('')
    setPageError('')
    setSuccess('')
    setFormOpen(true)
  }

  async function handleRemoveMovement(movement) {
    if (!window.confirm(`Excluir este ajuste de ${movement.productName}? O saldo será recalculado.`)) return

    setSaving(true)
    setFormError('')
    setPageError('')
    setSuccess('')
    try {
      await removeStockAdjustment(movement.id)
      setSuccess(`Ajuste de ${movement.productName} excluído e estoque recalculado.`)
      setLoading(true)
      setReload((value) => value + 1)
    } catch (error) {
      setPageError(error.message || 'Não foi possível excluir o ajuste.')
    } finally {
      setSaving(false)
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const quantity = Number(form.quantity)
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      setFormError('Informe uma quantidade inteira maior que zero.')
      return
    }

    setSaving(true)
    setFormError('')
    setPageError('')
    setSuccess('')
    try {
      const adjustment = {
        productId: form.productId,
        quantityDelta: form.direction === 'entry' ? quantity : -quantity,
        note: form.note,
      }
      const product = editingMovementId
        ? await updateStockAdjustment(editingMovementId, adjustment)
        : await adjustStock(adjustment)
      setSuccess(`${product.name}: saldo atualizado para ${formatQuantity(product.stock)} unidade(s).`)
      setFormOpen(false)
      setEditingMovementId(null)
      setForm(emptyAdjustment)
      setLoading(true)
      setReload((value) => value + 1)
    } catch (error) {
      setFormError(error.message || 'Não foi possível registrar o ajuste.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="module-page data-page">
      <section className="module-page-heading">
        <div>
          <div className="eyebrow"><span className="live-dot" /> OPERAÇÃO DA EMPRESA</div>
          <h1>Estoque</h1>
          <p>Posição atual, níveis mínimos e movimentações registradas.</p>
        </div>
        <button type="button" className="primary-button" onClick={() => openAdjustment()}>
          <Icon name="plus" size={17} /> Ajustar estoque
        </button>
      </section>

      {pageError && <p className="page-error" role="alert">{pageError}</p>}
      {success && <p className="page-success" role="status">{success}</p>}

      <section className="metrics-grid product-metrics" aria-label="Resumo do estoque">
        <StatCard metric={{ label: 'Produtos ativos', value: formatQuantity(products.length), icon: 'box', note: 'Itens com estoque controlado' }} index={0} />
        <StatCard metric={{ label: 'Unidades em estoque', value: formatQuantity(totalUnits), icon: 'inventory', note: 'Saldo atual dos produtos' }} index={1} />
        <StatCard metric={{ label: 'Estoque baixo', value: formatQuantity(lowStockCount), icon: 'alert', note: 'No mínimo ou abaixo dele', warning: lowStockCount > 0 }} index={2} />
      </section>

      {formOpen && (
        <section className="panel product-form-panel" aria-labelledby="stock-adjustment-title">
          <div className="panel-heading panel-heading--compact">
            <div><h2 id="stock-adjustment-title">{editingMovementId ? 'Editar ajuste manual' : 'Ajuste manual'}</h2><p>{editingMovementId ? 'A alteração desfaz o impacto anterior e recalcula o saldo.' : 'O ajuste será registrado no histórico de estoque.'}</p></div>
            <button type="button" className="icon-button" aria-label="Fechar ajuste" onClick={() => setFormOpen(false)}><Icon name="close" size={18} /></button>
          </div>
          <form className="product-form" onSubmit={handleSubmit}>
            <label className="form-field product-field-wide"><span>Produto *</span>
              <select required disabled={Boolean(editingMovementId)} value={form.productId} onChange={(event) => setForm((current) => ({ ...current, productId: event.target.value }))}>
                <option value="">Selecione um produto</option>
                {products.map((product) => <option key={product.id} value={product.id}>{product.name} · saldo {formatQuantity(product.stock)}</option>)}
              </select>
            </label>
            <label className="form-field"><span>Operação *</span>
              <select value={form.direction} onChange={(event) => setForm((current) => ({ ...current, direction: event.target.value }))}>
                <option value="entry">Entrada</option>
                <option value="exit">Saída</option>
              </select>
            </label>
            <label className="form-field"><span>Quantidade *</span><input type="number" min="1" step="1" required value={form.quantity} onChange={(event) => setForm((current) => ({ ...current, quantity: event.target.value }))} /></label>
            <label className="form-field product-field-wide"><span>Motivo *</span><input maxLength="200" required value={form.note} onChange={(event) => setForm((current) => ({ ...current, note: event.target.value }))} placeholder="Ex.: contagem física, avaria ou ajuste operacional" /></label>
            {formError && <p className="page-error product-form-error" role="alert">{formError}</p>}
            <div className="product-form-actions">
              <button type="button" className="secondary-button" onClick={() => setFormOpen(false)}>Cancelar</button>
              <button type="submit" className="primary-button" disabled={saving || products.length === 0}>{saving ? 'Salvando…' : editingMovementId ? 'Salvar alteração' : 'Registrar ajuste'}</button>
            </div>
          </form>
        </section>
      )}

      <section className="panel product-list-panel">
        <div className="panel-heading panel-heading--compact">
          <div><h2>Posição de estoque</h2><p>{formatQuantity(visibleProducts.length)} produtos exibidos</p></div>
          <label className="product-search"><Icon name="search" size={17} /><span className="sr-only">Pesquisar estoque</span><input type="search" placeholder="Produto, código ou categoria" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        </div>
        <label className="stock-low-filter"><input type="checkbox" checked={lowOnly} onChange={(event) => setLowOnly(event.target.checked)} /> Somente estoque baixo</label>
        {loading ? <p className="empty-inline">Carregando posição…</p> : visibleProducts.length === 0 ? (
          <div className="empty-state"><strong>{products.length ? 'Nenhum produto neste filtro' : 'Nenhum produto cadastrado'}</strong><p>{products.length ? 'Altere a busca ou desative o filtro de estoque baixo.' : 'Cadastre produtos para acompanhar os saldos.'}</p></div>
        ) : (
          <div className="table-scroll">
            <table className="seller-table products-table">
              <thead><tr><th>PRODUTO</th><th>CÓDIGO</th><th>DISPONÍVEL</th><th>MÍNIMO</th><th>SITUAÇÃO</th><th>AÇÃO</th></tr></thead>
              <tbody>
                {visibleProducts.map((product) => {
                  const isLow = product.stock <= product.minStock
                  return (
                    <tr key={product.id}>
                      <td><span className="product-name">{product.name}<small>{product.category || 'Sem categoria'}</small></span></td>
                      <td>{product.barcode || '—'}</td>
                      <td>{formatQuantity(product.stock)}</td>
                      <td>{formatQuantity(product.minStock)}</td>
                      <td><span className={`stock-status${isLow ? ' stock-status--low' : ''}`}><i />{isLow ? 'Baixo' : 'Normal'}</span></td>
                      <td><button type="button" className="small-action-button" onClick={() => openAdjustment(product.id)}>Ajustar</button></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel product-list-panel">
        <div className="panel-heading panel-heading--compact"><div><h2>Movimentações recentes</h2><p>Últimos 100 registros da empresa</p></div></div>
        {loading ? <p className="empty-inline">Carregando movimentações…</p> : movements.length === 0 ? (
          <div className="empty-state"><strong>Nenhuma movimentação registrada</strong><p>Entradas, ajustes e vendas aparecerão aqui.</p></div>
        ) : (
          <div className="table-scroll">
            <table className="seller-table">
              <thead><tr><th>DATA</th><th>PRODUTO</th><th>TIPO</th><th>QUANTIDADE</th><th>MOTIVO</th><th>USUÁRIO</th><th>AÇÃO</th></tr></thead>
              <tbody>
                {movements.map((movement) => (
                  <tr key={movement.id}>
                    <td>{formatDate(movement.createdAt, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                    <td>{movement.productName}</td>
                    <td>{movementLabels[movement.movementType] || movement.movementType}</td>
                    <td>{movement.quantityDelta > 0 ? '+' : ''}{formatQuantity(movement.quantityDelta)}</td>
                    <td>{movement.note}</td>
                    <td>{movement.userName}</td>
                    <td>
                      {movement.movementType === 'adjustment' ? (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button type="button" className="small-action-button" disabled={saving} onClick={() => openMovementEdit(movement)}>Editar</button>
                          <button type="button" className="small-action-button small-action-button--danger" disabled={saving} onClick={() => handleRemoveMovement(movement)}>Excluir</button>
                        </div>
                      ) : '—'}
                    </td>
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

export default StockPage