import { useEffect, useState } from 'react'
import Icon from '../components/Icon.jsx'
import { createPurchase, getPurchaseDetail, getPurchaseXmlUrl, importPurchaseXml, listProducts, listPurchases, listSuppliers } from '../services/commerce-api.js'
import { formatDate, formatMoney, formatQuantity, parseMoneyToCents } from '../../js/utils/format.js'

function escapePrintHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;')
}

function today() {
  return new Date().toISOString().slice(0, 10)
}

function emptyItem() {
  return { productId: '', quantity: '1', unitCost: '', tax: '0,00' }
}

function priceInput(cents) {
  return (cents / 100).toFixed(2).replace('.', ',')
}

function PurchasesPage({ onNavigate }) {
  const [suppliers, setSuppliers] = useState([])
  const [products, setProducts] = useState([])
  const [purchases, setPurchases] = useState([])
  const [formOpen, setFormOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [reload, setReload] = useState(0)
  const [selectedXml, setSelectedXml] = useState(null)
  const [pageError, setPageError] = useState('')
  const [formError, setFormError] = useState('')
  const [success, setSuccess] = useState('')
  const [form, setForm] = useState({
    supplierId: '',
    invoiceNumber: '',
    series: '1',
    accessKey: '',
    issuedAt: today(),
    dueDate: today(),
    discount: '0,00',
    otherCharges: '0,00',
    items: [emptyItem()],
  })

  useEffect(() => {
    let active = true
    Promise.all([listSuppliers(), listProducts(), listPurchases()])
      .then(([supplierList, productList, purchaseList]) => {
        if (!active) return
        setSuppliers(supplierList)
        setProducts(productList)
        setPurchases(purchaseList)
      })
      .catch((error) => {
        if (active) setPageError(error.message || 'Não foi possível carregar as compras.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [reload])

  function resetForm() {
    setForm({
      supplierId: '',
      invoiceNumber: '',
      series: '1',
      accessKey: '',
      issuedAt: today(),
      dueDate: today(),
      discount: '0,00',
      otherCharges: '0,00',
      items: [emptyItem()],
    })
  }

  function updateItem(index, field, value) {
    setForm((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) => {
        if (itemIndex !== index) return item
        if (field === 'productId') {
          const product = products.find((candidate) => candidate.id === value)
          return { ...item, productId: value, unitCost: product ? priceInput(product.costCents) : item.unitCost }
        }
        return { ...item, [field]: value }
      }),
    }))
  }

  function startManualEntry() {
    resetForm()
    setFormError('')
    setPageError('')
    setSuccess('')
    setFormOpen(true)
  }

  const itemTotals = form.items.map((item) => {
    const unitCostCents = parseMoneyToCents(item.unitCost)
    const taxCents = parseMoneyToCents(item.tax)
    const quantity = Number(item.quantity)
    return {
      lineCents: unitCostCents !== null && Number.isSafeInteger(quantity) && quantity > 0
        ? unitCostCents * quantity
        : 0,
      taxCents: taxCents ?? 0,
    }
  })
  const subtotalCents = itemTotals.reduce((sum, item) => sum + item.lineCents, 0)
  const taxCents = itemTotals.reduce((sum, item) => sum + item.taxCents, 0)
  const discountCents = parseMoneyToCents(form.discount) ?? 0
  const otherChargesCents = parseMoneyToCents(form.otherCharges) ?? 0
  const totalCents = subtotalCents - discountCents + taxCents + otherChargesCents

  async function handleManualSubmit(event) {
    event.preventDefault()
    const parsedItems = form.items.map((item) => ({
      productId: item.productId,
      quantity: Number(item.quantity),
      unitCostCents: parseMoneyToCents(item.unitCost),
      taxCents: parseMoneyToCents(item.tax),
    }))
    if (parsedItems.some((item) => !item.productId || !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.unitCostCents === null || item.taxCents === null)) {
      setFormError('Revise os produtos, quantidades e valores dos itens.')
      return
    }
    const discount = parseMoneyToCents(form.discount)
    const charges = parseMoneyToCents(form.otherCharges)
    if (discount === null || charges === null || discount > subtotalCents) {
      setFormError('Informe desconto e encargos válidos; o desconto não pode superar o subtotal.')
      return
    }

    setSaving(true)
    setFormError('')
    setPageError('')
    setSuccess('')
    try {
      const purchase = await createPurchase({
        supplierId: form.supplierId,
        invoiceNumber: form.invoiceNumber,
        series: form.series,
        accessKey: form.accessKey,
        issuedAt: form.issuedAt,
        dueDate: form.dueDate,
        discountCents: discount,
        otherChargesCents: charges,
        items: parsedItems,
      })
      setSuccess(`NF ${purchase.invoiceNumber} lançada. Estoque atualizado e conta a pagar criada.`)
      setFormOpen(false)
      resetForm()
      setLoading(true)
      setReload((value) => value + 1)
    } catch (error) {
      setFormError(error.message || 'Não foi possível lançar a nota de compra.')
    } finally {
      setSaving(false)
    }
  }

  async function handlePrintPurchase(purchaseId) {
    try {
      const purchase = await getPurchaseDetail(purchaseId)
      const printWindow = window.open('', '_blank', 'width=900,height=700')
      if (!printWindow) {
        setPageError('Permita pop-ups para imprimir o comprovante da compra.')
        return
      }
      const items = purchase.items.map((item) => `
        <tr><td>${escapePrintHtml(item.productName)}</td><td>${item.quantity}</td><td>${formatMoney(item.unitCostCents)}</td><td>${formatMoney(item.lineTotalCents)}</td></tr>`).join('')
      printWindow.document.write(`<!doctype html><html><head><title>Compra NF ${purchase.invoiceNumber}</title><style>
        body{font-family:Arial,sans-serif;color:#111;margin:24px} h1{font-size:22px} h2{font-size:15px;margin-top:24px}
        table{width:100%;border-collapse:collapse;margin-top:12px} th,td{border-bottom:1px solid #ccc;padding:8px;text-align:left} .total{text-align:right;font-size:18px;font-weight:bold;margin-top:16px}
        .meta{color:#555;font-size:13px} @media print{button{display:none}}
      </style></head><body><button onclick="window.print()">Imprimir</button><h1>Comprovante interno de compra</h1>
        <div class="meta">NF ${purchase.invoiceNumber}/${purchase.series} · Emissão ${formatDate(`${purchase.issuedAt}T00:00:00`, { day: '2-digit', month: '2-digit', year: 'numeric' })}<br>
        Fornecedor: ${escapePrintHtml(purchase.supplier.name)} · CNPJ ${escapePrintHtml(purchase.supplier.cnpj)}</div>
        <h2>Itens</h2><table><thead><tr><th>Produto</th><th>Qtd.</th><th>Unitário</th><th>Total</th></tr></thead><tbody>${items}</tbody></table>
        <p class="total">Subtotal: ${formatMoney(purchase.subtotalCents)} · Impostos: ${formatMoney(purchase.taxCents)} · Total: ${formatMoney(purchase.totalCents)}</p>
        <p class="meta">Documento interno sem validade fiscal. A validade fiscal exige NF-e autorizada pela SEFAZ.</p></body></html>`)
      printWindow.document.close()
    } catch (requestError) {
      setPageError(requestError.message || 'Não foi possível preparar a impressão.')
    }
  }

  async function handleXmlImport() {
    if (!selectedXml) {
      setPageError('Selecione um arquivo XML de NF-e.')
      return
    }
    setSaving(true)
    setPageError('')
    setSuccess('')
    try {
      const purchase = await importPurchaseXml(await selectedXml.text())
      setSuccess(`NF ${purchase.invoiceNumber} importada e lançada. Estoque atualizado e conta a pagar criada.`)
      setSelectedXml(null)
      setLoading(true)
      setReload((value) => value + 1)
    } catch (error) {
      setPageError(error.message || 'Não foi possível importar o XML da NF-e.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="module-page data-page">
      <section className="module-page-heading">
        <div>
          <div className="eyebrow"><span className="live-dot" /> ENTRADAS DA EMPRESA</div>
          <h1>Compras</h1>
          <p>Lance notas de entrada, atualize estoque e gere contas a pagar.</p>
        </div>
        <div className="product-row-actions">
          <button type="button" className="secondary-button" onClick={() => onNavigate('Fornecedores')}>Fornecedores</button>
          <button type="button" className="primary-button" onClick={startManualEntry} disabled={suppliers.length === 0 || products.length === 0}><Icon name="plus" size={17} /> Nova NF de compra</button>
        </div>
      </section>

      {pageError && <p className="page-error" role="alert">{pageError}</p>}
      {success && <p className="page-success" role="status">{success}</p>}

      <section className="panel product-list-panel">
        <div className="panel-heading panel-heading--compact">
          <div><h2>Importar NF-e por XML</h2><p>O fornecedor é localizado pelo CNPJ e os produtos pelo código de barras.</p></div>
          <Icon name="receipt" size={18} />
        </div>
        <div className="product-form-actions">
          <label className="form-field"><span>Arquivo XML</span><input type="file" accept=".xml,application/xml,text/xml" onChange={(event) => setSelectedXml(event.target.files?.[0] || null)} /></label>
          <button type="button" className="secondary-button" disabled={!selectedXml || saving} onClick={handleXmlImport}>{saving ? 'Importando…' : 'Importar e lançar XML'}</button>
        </div>
      </section>

      {suppliers.length === 0 && !loading && <p className="page-error" role="alert">Cadastre um fornecedor antes de lançar uma compra.</p>}
      {products.length === 0 && !loading && <p className="page-error" role="alert">Cadastre produtos antes de lançar uma compra.</p>}

      {formOpen && (
        <section className="panel product-form-panel" aria-labelledby="purchase-form-title">
          <div className="panel-heading panel-heading--compact">
            <div><h2 id="purchase-form-title">Entrada manual de NF</h2><p>O estoque e a conta a pagar serão atualizados juntos.</p></div>
            <button type="button" className="icon-button" aria-label="Fechar formulário" onClick={() => setFormOpen(false)}><Icon name="close" size={18} /></button>
          </div>
          <form className="product-form" onSubmit={handleManualSubmit}>
            <label className="form-field product-field-wide"><span>Fornecedor *</span>
              <select required value={form.supplierId} onChange={(event) => setForm((current) => ({ ...current, supplierId: event.target.value }))}>
                <option value="">Selecione um fornecedor</option>
                {suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name} · {supplier.cnpj}</option>)}
              </select>
            </label>
            <label className="form-field"><span>Número da nota *</span><input required maxLength="32" value={form.invoiceNumber} onChange={(event) => setForm((current) => ({ ...current, invoiceNumber: event.target.value }))} /></label>
            <label className="form-field"><span>Série *</span><input required maxLength="10" value={form.series} onChange={(event) => setForm((current) => ({ ...current, series: event.target.value }))} /></label>
            <label className="form-field product-field-wide"><span>Chave de acesso</span><input inputMode="numeric" maxLength="54" value={form.accessKey} onChange={(event) => setForm((current) => ({ ...current, accessKey: event.target.value }))} /></label>
            <label className="form-field"><span>Emissão *</span><input type="date" required value={form.issuedAt} onChange={(event) => setForm((current) => ({ ...current, issuedAt: event.target.value }))} /></label>
            <label className="form-field"><span>Vencimento *</span><input type="date" required value={form.dueDate} onChange={(event) => setForm((current) => ({ ...current, dueDate: event.target.value }))} /></label>

            <div className="product-field-wide">
              <div className="panel-heading panel-heading--compact"><div><h3>Itens da nota</h3><p>{form.items.length} linhas</p></div><button type="button" className="small-action-button" onClick={() => setForm((current) => ({ ...current, items: [...current.items, emptyItem()] }))}>Adicionar item</button></div>
              <div className="table-scroll">
                <table className="seller-table">
                  <thead><tr><th>PRODUTO</th><th>QTD.</th><th>CUSTO UNIT. (R$)</th><th>IMPOSTOS (R$)</th><th>TOTAL</th><th></th></tr></thead>
                  <tbody>
                    {form.items.map((item, index) => {
                      const row = itemTotals[index]
                      return (
                        <tr key={`${index}-${item.productId}`}>
                          <td><select required aria-label={`Produto do item ${index + 1}`} value={item.productId} onChange={(event) => updateItem(index, 'productId', event.target.value)}><option value="">Selecione</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}</select></td>
                          <td><input aria-label={`Quantidade do item ${index + 1}`} type="number" min="1" step="1" required value={item.quantity} onChange={(event) => updateItem(index, 'quantity', event.target.value)} /></td>
                          <td><input aria-label={`Custo unitário do item ${index + 1}`} inputMode="decimal" required value={item.unitCost} onChange={(event) => updateItem(index, 'unitCost', event.target.value)} /></td>
                          <td><input aria-label={`Impostos do item ${index + 1}`} inputMode="decimal" required value={item.tax} onChange={(event) => updateItem(index, 'tax', event.target.value)} /></td>
                          <td>{formatMoney(row.lineCents)}</td>
                          <td><button type="button" className="remove-cart-line" aria-label={`Remover item ${index + 1}`} disabled={form.items.length === 1} onClick={() => setForm((current) => ({ ...current, items: current.items.filter((_line, lineIndex) => lineIndex !== index) }))}><Icon name="close" size={15} /></button></td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            <label className="form-field"><span>Desconto total (R$)</span><input inputMode="decimal" value={form.discount} onChange={(event) => setForm((current) => ({ ...current, discount: event.target.value }))} /></label>
            <label className="form-field"><span>Frete/outros (R$)</span><input inputMode="decimal" value={form.otherCharges} onChange={(event) => setForm((current) => ({ ...current, otherCharges: event.target.value }))} /></label>
            <div className="product-field-wide cart-totals">
              <div><span>Subtotal</span><strong>{formatMoney(subtotalCents)}</strong></div>
              <div><span>Impostos</span><strong>{formatMoney(taxCents)}</strong></div>
              <div><span>Desconto e encargos</span><strong>{formatMoney(otherChargesCents - discountCents)}</strong></div>
              <div className="cart-total"><span>Total da NF / conta a pagar</span><strong>{formatMoney(totalCents)}</strong></div>
            </div>
            {formError && <p className="page-error product-form-error" role="alert">{formError}</p>}
            <div className="product-form-actions">
              <button type="button" className="secondary-button" onClick={() => setFormOpen(false)}>Cancelar</button>
              <button type="submit" className="primary-button" disabled={saving}>{saving ? 'Lançando…' : 'Lançar NF e atualizar estoque'}</button>
            </div>
          </form>
        </section>
      )}

      <section className="panel product-list-panel">
        <div className="panel-heading panel-heading--compact"><div><h2>Notas de entrada</h2><p>{purchases.length} notas recentes</p></div></div>
        {loading ? <p className="empty-inline">Carregando compras…</p> : purchases.length === 0 ? (
          <div className="empty-state"><strong>Nenhuma compra lançada</strong><p>Notas manuais e XML importados aparecerão aqui.</p></div>
        ) : (
          <div className="table-scroll">
            <table className="seller-table">
              <thead><tr><th>NOTA</th><th>FORNECEDOR</th><th>EMISSÃO</th><th>ITENS</th><th>TOTAL</th><th>VENCIMENTO</th><th>CONTAS A PAGAR</th><th>ORIGEM</th><th>AÇÃO</th></tr></thead>
              <tbody>
                {purchases.map((purchase) => (
                  <tr key={purchase.id}>
                    <td>{purchase.invoiceNumber}/{purchase.series}</td>
                    <td>{purchase.supplierName}</td>
                    <td>{formatDate(`${purchase.issuedAt}T00:00:00`, { day: '2-digit', month: '2-digit', year: 'numeric' })}</td>
                    <td>{formatQuantity(purchase.itemCount)}</td>
                    <td>{formatMoney(purchase.totalCents)}</td>
                    <td>{formatDate(`${purchase.dueDate}T00:00:00`, { day: '2-digit', month: '2-digit', year: 'numeric' })}</td>
                    <td><span className="stock-status stock-status--low"><i />{purchase.paymentStatus === 'pending' ? 'Pendente' : 'Paga'}</span></td>
                    <td>{purchase.source === 'xml' ? 'XML' : 'Manual'}</td>
                    <td>
                      <span className="product-row-actions">
                        <button type="button" className="small-action-button" onClick={() => handlePrintPurchase(purchase.id)}>Imprimir</button>
                        {purchase.source === 'xml' && <a className="small-action-button" href={getPurchaseXmlUrl(purchase.id)} download>XML</a>}
                      </span>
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

export default PurchasesPage