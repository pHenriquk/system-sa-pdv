import { useEffect, useMemo, useState } from 'react'
import Icon from '../components/Icon.jsx'
import { findProducts, finalizeSale, getOrganizationSettings, listProducts } from '../services/commerce-api.js'
import { formatDate, formatMoney, formatQuantity, parseMoneyToCents } from '../../js/utils/format.js'

const paymentLabels = {
  cash: 'Dinheiro',
  pix: 'PIX',
  credit: 'Cartão de crédito',
  debit: 'Cartão de débito',
}

function PosPage({ onNavigate }) {
  const [products, setProducts] = useState([])
  const [cart, setCart] = useState([])
  const [search, setSearch] = useState('')
  const [discountInput, setDiscountInput] = useState('0,00')
  const [paymentMethod, setPaymentMethod] = useState('cash')
  const [receivedInput, setReceivedInput] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [pageError, setPageError] = useState('')
  const [success, setSuccess] = useState('')
  const [lastSale, setLastSale] = useState(null)
  const [lastReceipt, setLastReceipt] = useState(null)
  const [organizationSettings, setOrganizationSettings] = useState(null)

  useEffect(() => {
    let active = true
    Promise.all([listProducts(), getOrganizationSettings().catch(() => null)])
      .then(([items, settings]) => {
        if (active) {
          setProducts(items)
          setOrganizationSettings(settings)
        }
      })
      .catch((error) => {
        if (active) setPageError(error.message || 'Não foi possível carregar o catálogo.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const availableProducts = useMemo(
    () => findProducts(products, search).filter((product) => product.stock > 0),
    [products, search],
  )
  const subtotalCents = cart.reduce(
    (sum, line) => sum + line.product.priceCents * line.quantity,
    0,
  )
  const cartItemCount = cart.reduce((sum, line) => sum + line.quantity, 0)
  const discountCents = parseMoneyToCents(discountInput)
  const receivedCents = parseMoneyToCents(receivedInput)
  const validDiscount = discountCents !== null && discountCents < subtotalCents
  const totalCents = subtotalCents - (discountCents ?? 0)
  const changeCents = receivedCents !== null && receivedCents >= totalCents
    ? receivedCents - totalCents
    : null

  function addProduct(product) {
    setPageError('')
    setSuccess('')
    const currentLine = cart.find((line) => line.product.id === product.id)
    if (currentLine?.quantity >= product.stock) {
      setPageError(`Estoque disponível de ${product.name}: ${formatQuantity(product.stock)} un.`)
      return
    }

    setCart((current) => {
      const line = current.find((item) => item.product.id === product.id)
      if (line) {
        return current.map((item) => item.product.id === product.id
          ? { ...item, quantity: item.quantity + 1 }
          : item)
      }
      return [...current, { product, quantity: 1 }]
    })
  }

  function changeQuantity(productId, amount) {
    setCart((current) => current
      .map((line) => line.product.id === productId
        ? { ...line, quantity: line.quantity + amount }
        : line)
      .filter((line) => line.quantity > 0))
  }

  async function handleFinishSale(event) {
    event.preventDefault()
    if (!validDiscount) {
      setPageError('O desconto deve ser menor que o subtotal.')
      return
    }
    if (paymentMethod === 'cash' && (receivedCents === null || receivedCents < totalCents)) {
      setPageError('O valor recebido precisa cobrir o total da venda.')
      return
    }

    const completedCart = cart.map((line) => ({
      name: line.product.name,
      barcode: line.product.barcode,
      quantity: line.quantity,
      unitPriceCents: line.product.priceCents,
      lineTotalCents: line.product.priceCents * line.quantity,
    }))

    setSaving(true)
    setPageError('')
    setSuccess('')
    let sale
    try {
      sale = await finalizeSale({
        items: cart.map((line) => ({ productId: line.product.id, quantity: line.quantity })),
        discountCents,
        paymentMethod,
        amountReceivedCents: receivedCents ?? 0,
      })
    } catch (error) {
      let errorMessage = error.message || 'Não foi possível concluir a venda.'
      try {
        const currentProducts = await listProducts()
        setProducts(currentProducts)
        setCart((current) => current.map((line) => {
          const currentProduct = currentProducts.find((product) => product.id === line.product.id)
          return currentProduct ? { ...line, product: currentProduct } : line
        }))
      } catch (refreshError) {
        errorMessage = `${errorMessage} Não foi possível atualizar o catálogo: ${refreshError.message}`
      }
      setPageError(errorMessage)
      setSaving(false)
      return
    }

    setCart([])
    setDiscountInput('0,00')
    setReceivedInput('')
    setLastSale(sale)
    setLastReceipt({
      sale,
      items: completedCart,
      discountCents,
      receivedCents,
    })
    setSuccess(`Venda #${sale.id.slice(0, 8).toUpperCase()} concluída. O estoque foi atualizado no servidor.`)
    if (organizationSettings?.autoPrintReceipt) {
      printSaleReceipt(sale, completedCart, discountCents, receivedCents)
    }
    setSaving(false)

    try {
      setProducts(await listProducts())
    } catch (error) {
      setPageError(`A venda foi concluída, mas o catálogo não atualizou: ${error.message}`)
    }
  }

  function printSaleReceipt(sale, saleItems, discount, received) {
    const printWindow = window.open('', '_blank', 'width=520,height=700')
    if (!printWindow) {
      setPageError('Venda concluída. Permita pop-ups para imprimir o comprovante.')
      return
    }

    const escapeHtml = (value) => String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#039;')

    const rows = saleItems.map((item) => `<tr><td>${escapeHtml(item.name)}</td><td>${formatQuantity(item.quantity)}</td><td>${formatMoney(item.lineTotalCents)}</td></tr>`).join('')
    const change = paymentMethod === 'cash' && received !== null
      ? Math.max(0, received - sale.totalCents)
      : 0

    printWindow.document.write(`<!doctype html><html><head><title>Venda ${sale.id.slice(0, 8).toUpperCase()}</title><style>
      *{box-sizing:border-box}body{width:80mm;margin:0 auto;padding:8mm;font-family:'Courier New',monospace;color:#111;font-size:12px}h1{text-align:center;font-size:17px;margin:0 0 10px}p{margin:5px 0}.center{text-align:center}.meta{border-top:1px dashed #333;border-bottom:1px dashed #333;padding:7px 0}.line{border-bottom:1px dashed #777;padding:5px 0}.total{margin-top:8px;font-size:14px;font-weight:bold}.notice{text-align:center;border-top:1px dashed #333;margin-top:10px;padding-top:8px;font-size:10px}table{width:100%;border-collapse:collapse}th{text-align:left;border-bottom:1px solid #333}th:last-child,td:last-child{text-align:right}td{padding:5px 0;border-bottom:1px dotted #aaa}@media print{body{width:80mm;padding:3mm}.print-button{display:none}}</style></head>
      <body><button class="print-button" onclick="window.print()">Imprimir</button><h1>${escapeHtml(organizationSettings?.receiptTitle || organizationSettings?.tradeName || 'SYSTEM S.A.')}</h1><p class="center">COMPROVANTE DE VENDA</p>
      <div class="meta"><p>Venda #${escapeHtml(sale.id.slice(0, 8).toUpperCase())}</p><p>${escapeHtml(formatDate(sale.soldAt, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }))}</p><p>Pagamento: ${escapeHtml(paymentLabels[sale.paymentMethod])}</p></div>
      <table><thead><tr><th>Item</th><th>Qtd.</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="line">Subtotal: ${formatMoney(sale.subtotalCents)}</p><p class="line">Desconto: ${formatMoney(discount)}</p><p class="total">TOTAL: ${formatMoney(sale.totalCents)}</p>
      ${paymentMethod === 'cash' ? `<p>Recebido: ${formatMoney(received ?? 0)}</p><p>Troco: ${formatMoney(change)}</p>` : ''}
      <p class="line">Valor aproximado dos tributos: ${formatMoney(sale.approximateTaxCents || 0)} (${((sale.approximateTaxRateBps || 0) / 100).toFixed(2).replace('.', ',')}%)</p>
      <p class="notice">${escapeHtml(organizationSettings?.receiptFooter || 'Obrigado pela preferência!')}<br>DOCUMENTO INTERNO SEM VALIDADE FISCAL</p></body></html>`)
    printWindow.document.close()
  }

  return (
    <div className="module-page data-page">
      <section className="module-page-heading">
        <div>
          <div className="eyebrow"><span className="live-dot" /> OPERAÇÃO DA EMPRESA</div>
          <h1>Frente de Caixa</h1>
          <p>Monte o carrinho e registre uma venda com baixa de estoque atômica no servidor.</p>
        </div>
        <span className="local-storage-chip"><Icon name="inventory" size={15} /> Dados centralizados</span>
      </section>

      <div className="local-data-notice"><Icon name="alert" size={15} /> Vendas e estoque são compartilhados na empresa. O comprovante é interno e não tem validade fiscal.</div>
      {pageError && <p className="page-error" role="alert">{pageError}</p>}
      {success && <p className="page-success" role="status">{success}</p>}

      <div className="pos-layout">
        <section className="panel pos-panel">
          <div className="panel-heading"><div><h2>Adicionar produtos</h2><p>Pesquise pelo nome, categoria ou código de barras.</p></div></div>
          <label className="product-search pos-search"><Icon name="search" size={18} /><span className="sr-only">Pesquisar produtos para venda</span><input type="search" placeholder="Buscar produto ou bipar código" value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            const exact = products.find((product) => product.barcode === search.trim() && product.stock > 0)
            if (exact) {
              addProduct(exact)
              setSearch('')
            }
          }} /></label>
          <div className="pos-product-list">
            {loading ? <p className="empty-inline">Carregando catálogo…</p> : availableProducts.length === 0 ? (
              <div className="empty-state"><Icon name={products.length ? 'search' : 'box'} size={23} /><strong>{products.length ? 'Nenhum produto disponível' : 'Catálogo vazio'}</strong><p>{products.length ? 'Tente outra busca ou confira os níveis de estoque.' : 'Cadastre produtos antes de registrar uma venda.'}</p>{!products.length && <button type="button" className="secondary-button" onClick={() => onNavigate('Produtos')}>Ir para produtos</button>}</div>
            ) : availableProducts.map((product) => (
              <article className="pos-product-row" key={product.id}>
                <span className="product-thumb"><Icon name="box" size={17} /></span>
                <span className="product-name">{product.name}<small>{product.barcode ? `Código ${product.barcode} · ` : ''}{formatQuantity(product.stock)} em estoque</small></span>
                <strong className="seller-revenue">{formatMoney(product.priceCents)}</strong>
                <button type="button" className="add-product-button" onClick={() => addProduct(product)} aria-label={`Adicionar ${product.name}`}><Icon name="plus" size={17} /></button>
              </article>
            ))}
          </div>
        </section>

        <section className="panel cart-panel">
          <div className="panel-heading panel-heading--compact"><div><h2>Carrinho</h2><p>{formatQuantity(cartItemCount)} {cartItemCount === 1 ? 'item' : 'itens'}</p></div></div>
          <div className="cart-lines">
            {cart.length === 0 ? <div className="empty-state cart-empty"><Icon name="cart" size={24} /><strong>Carrinho vazio</strong><p>Adicione produtos para iniciar a venda.</p></div> : cart.map((line) => (
              <article className="cart-line" key={line.product.id}>
                <span className="cart-line-info"><strong>{line.product.name}</strong><small>{formatMoney(line.product.priceCents)} cada</small></span>
                <span className="quantity-controls">
                  <button type="button" aria-label={`Diminuir ${line.product.name}`} onClick={() => changeQuantity(line.product.id, -1)}>−</button>
                  <span>{formatQuantity(line.quantity)}</span>
                  <button type="button" aria-label={`Aumentar ${line.product.name}`} disabled={line.quantity >= line.product.stock} onClick={() => changeQuantity(line.product.id, 1)}>+</button>
                </span>
                <strong>{formatMoney(line.product.priceCents * line.quantity)}</strong>
                <button type="button" className="remove-cart-line" aria-label={`Remover ${line.product.name}`} onClick={() => setCart((current) => current.filter((item) => item.product.id !== line.product.id))}><Icon name="close" size={15} /></button>
              </article>
            ))}
          </div>

          <div className="cart-totals">
            <div><span>Subtotal</span><strong>{formatMoney(subtotalCents)}</strong></div>
            <div><label htmlFor="sale-discount">Desconto (R$)</label><input id="sale-discount" inputMode="decimal" value={discountInput} onChange={(event) => setDiscountInput(event.target.value)} /></div>
            <div className="cart-total"><span>Total</span><strong>{formatMoney(Math.max(0, totalCents))}</strong></div>
            {cart.length > 0 && !validDiscount && <p className="checkout-validation">O desconto precisa ser válido e menor que o subtotal.</p>}
          </div>

          <form className="checkout-form" onSubmit={handleFinishSale}>
            <label className="form-field"><span>Forma de pagamento</span>
              <select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}>
                <option value="cash">Dinheiro</option><option value="pix">PIX</option><option value="credit">Cartão de crédito</option><option value="debit">Cartão de débito</option>
              </select>
            </label>
            {paymentMethod === 'cash' && (
              <label className="form-field"><span>Valor recebido (R$)</span><input inputMode="decimal" placeholder="0,00" value={receivedInput} onChange={(event) => setReceivedInput(event.target.value)} /></label>
            )}
            {paymentMethod === 'cash' && changeCents !== null && totalCents > 0 && <p className="change-message">Troco: {formatMoney(changeCents)}</p>}
            <p className="checkout-note">A forma de pagamento é registrada manualmente; não há integração com adquirente ou PIX.</p>
            <button type="submit" className="primary-button checkout-button" disabled={saving || !cart.length || !validDiscount || (paymentMethod === 'cash' && (receivedCents === null || receivedCents < totalCents))}>
              <Icon name="receipt" size={17} />{saving ? 'Registrando venda…' : 'Finalizar venda'}
            </button>
          </form>
        </section>
      </div>

      {lastSale && (
        <section className="panel last-sale-panel" aria-label="Última venda registrada">
          <div className="panel-heading panel-heading--compact"><div><h2>Venda #{lastSale.id.slice(0, 8).toUpperCase()} registrada</h2><p>{formatDate(lastSale.soldAt, { hour: '2-digit', minute: '2-digit' })} · {paymentLabels[lastSale.paymentMethod]} · Tributos: {formatMoney(lastSale.approximateTaxCents || 0)} ({((lastSale.approximateTaxRateBps || 0) / 100).toFixed(2).replace('.', ',')}%)</p></div><div className="product-row-actions"><strong className="seller-revenue">{formatMoney(lastSale.totalCents)}</strong>{lastReceipt && <button type="button" className="small-action-button" onClick={() => printSaleReceipt(lastReceipt.sale, lastReceipt.items, lastReceipt.discountCents, lastReceipt.receivedCents)}>Imprimir</button>}</div></div>
          <p className="last-sale-note">Comprovante interno sem validade fiscal. Estoque atualizado no servidor.</p>
        </section>
      )}
    </div>
  )
}

export default PosPage
