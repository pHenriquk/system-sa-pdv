import { useEffect, useState } from 'react'
import Icon from '../components/Icon.jsx'
import StatCard from '../components/StatCard.jsx'
import { getReportsData } from '../services/commerce-api.js'
import { formatMoney, formatQuantity } from '../../js/utils/format.js'

function today() {
  return new Date().toISOString().slice(0, 10)
}

function daysAgo(days) {
  const date = new Date()
  date.setDate(date.getDate() - days)
  return date.toISOString().slice(0, 10)
}

const initialStartDate = daysAgo(29)
const initialEndDate = today()

function ReportsPage() {
  const [startDate, setStartDate] = useState(initialStartDate)
  const [endDate, setEndDate] = useState(initialEndDate)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function loadReports(start = startDate, end = endDate) {
    setLoading(true)
    setError('')
    try {
      const result = await getReportsData(start, end)
      setData(result)
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível carregar os relatórios.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    getReportsData(initialStartDate, initialEndDate)
      .then((result) => { if (active) setData(result) })
      .catch((requestError) => { if (active) setError(requestError.message || 'Não foi possível carregar os relatórios.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  function exportPdf() {
    if (!data) return
    const printWindow = window.open('', '_blank', 'width=1100,height=800')
    if (!printWindow) {
      setError('Permita pop-ups para exportar o relatório em PDF.')
      return
    }

    const escapeHtml = (value) => String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#039;')

    const productRows = data.products.length
      ? data.products.map((item) => `<tr><td>${escapeHtml(item.name)}</td><td>${escapeHtml(item.ncm || '—')}</td><td>${formatQuantity(item.quantity)}</td><td>${formatMoney(item.revenueCents)}</td><td>${formatMoney(item.taxCents)}</td></tr>`).join('')
      : '<tr><td colspan="5">Nenhum produto vendido no período.</td></tr>'
    const stockRows = data.stock.length
      ? data.stock.map((item) => `<tr><td>${escapeHtml(item.name)}</td><td>${escapeHtml(item.ncm || '—')}</td><td>${formatQuantity(item.stock)}</td><td>${formatQuantity(item.minStock)}</td><td>${item.low ? 'Baixo' : 'Normal'}</td></tr>`).join('')
      : '<tr><td colspan="5">Nenhum produto cadastrado no estoque.</td></tr>'

    printWindow.document.write(`<!doctype html><html><head><title>Relatório ${data.period.startDate} a ${data.period.endDate}</title><style>
      @page{size:A4 landscape;margin:12mm}*{box-sizing:border-box}body{margin:0;color:#17202a;font-family:Arial,sans-serif;font-size:10px}header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #1f4e79;padding-bottom:8px;margin-bottom:10px}h1{font-size:20px;margin:0}h2{font-size:13px;margin:14px 0 6px;color:#1f4e79}.period{color:#555}.cards{display:grid;grid-template-columns:repeat(4,1fr);gap:7px;margin:8px 0}.card{border:1px solid #ccd6e0;padding:7px}.card strong{display:block;font-size:13px;margin-top:3px}table{width:100%;border-collapse:collapse}th{background:#eaf1f8;color:#1f4e79;text-align:left}th,td{border:1px solid #ccd6e0;padding:5px}td:nth-child(3),td:nth-child(4),td:nth-child(5){text-align:right}.actions{margin-bottom:8px}@media print{.actions{display:none}}button{padding:7px 12px}
    </style></head><body><div class="actions"><button onclick="window.print()">Salvar como PDF / Imprimir</button></div>
      <header><div><h1>SYSTEM S.A.</h1><strong>Relatório gerencial</strong></div><div class="period">Período: ${data.period.startDate} a ${data.period.endDate}</div></header>
      <div class="cards"><div class="card">Vendas concluídas<strong>${formatQuantity(summary.salesCount || 0)}</strong></div><div class="card">Faturamento<strong>${formatMoney(summary.revenueCents || 0)}</strong></div><div class="card">Lucro estimado<strong>${formatMoney(summary.profitCents || 0)}</strong></div><div class="card">Tributos aproximados<strong>${formatMoney(summary.taxCents || 0)}</strong></div></div>
      <div class="cards"><div class="card">Receitas financeiras<strong>${formatMoney(finance.incomeCents || 0)}</strong></div><div class="card">Despesas financeiras<strong>${formatMoney(finance.expenseCents || 0)}</strong></div><div class="card">Contas a pagar<strong>${formatMoney(finance.payablePendingCents || 0)}</strong></div><div class="card">Vencidos<strong>${formatMoney(finance.overdueCents || 0)}</strong></div></div>
      <h2>Produtos vendidos</h2><table><thead><tr><th>Produto</th><th>NCM</th><th>Quantidade</th><th>Faturamento</th><th>Tributos</th></tr></thead><tbody>${productRows}</tbody></table>
      <h2>Posição atual de estoque</h2><table><thead><tr><th>Produto</th><th>NCM</th><th>Saldo</th><th>Mínimo</th><th>Situação</th></tr></thead><tbody>${stockRows}</tbody></table>
    </body></html>`)
    printWindow.document.close()
  }

  const summary = data?.summary || {}
  const finance = data?.finance || {}

  return (
    <div className="module-page data-page">
      <section className="module-page-heading">
        <div><div className="eyebrow"><span className="live-dot" /> ANÁLISE DA EMPRESA</div><h1>Relatórios</h1><p>Vendas, produtos, estoque, tributos e contas no período selecionado.</p></div>
        <button type="button" className="primary-button" disabled={!data || loading} onClick={exportPdf}><Icon name="report" size={17} /> Exportar PDF</button>
      </section>

      <section className="panel product-form-panel">
        <div className="product-form" style={{ marginTop: 0 }}>
          <label className="form-field"><span>Data inicial</span><input type="date" value={startDate} max={endDate} onChange={(event) => setStartDate(event.target.value)} /></label>
          <label className="form-field"><span>Data final</span><input type="date" value={endDate} min={startDate} onChange={(event) => setEndDate(event.target.value)} /></label>
          <div className="product-form-actions"><button type="button" className="secondary-button" onClick={() => { setStartDate(daysAgo(29)); setEndDate(today()); loadReports(daysAgo(29), today()) }}>Últimos 30 dias</button><button type="button" className="primary-button" disabled={loading || !startDate || !endDate} onClick={() => loadReports()}>{loading ? 'Gerando…' : 'Gerar relatório'}</button></div>
        </div>
      </section>

      {error && <p className="page-error" role="alert">{error}</p>}

      {loading ? <p className="empty-inline">Gerando relatório…</p> : !data ? null : (
        <>
          <section className="metrics-grid product-metrics" aria-label="Resumo do relatório">
            <StatCard metric={{ label: 'Vendas concluídas', value: formatQuantity(summary.salesCount || 0), icon: 'receipt', note: 'No período selecionado' }} index={0} />
            <StatCard metric={{ label: 'Faturamento', value: formatMoney(summary.revenueCents || 0), icon: 'wallet', note: 'Total líquido de vendas' }} index={1} />
            <StatCard metric={{ label: 'Lucro estimado', value: formatMoney(summary.profitCents || 0), icon: 'chart', note: 'Vendas menos custo cadastrado' }} index={2} />
            <StatCard metric={{ label: 'Tributos aproximados', value: formatMoney(summary.taxCents || 0), icon: 'receipt', note: 'Lei da Transparência Fiscal' }} index={3} />
          </section>

          <section className="metrics-grid product-metrics" aria-label="Financeiro do período">
            <StatCard metric={{ label: 'Receitas financeiras', value: formatMoney(finance.incomeCents || 0), icon: 'wallet', note: 'Entradas registradas' }} index={0} />
            <StatCard metric={{ label: 'Despesas financeiras', value: formatMoney(finance.expenseCents || 0), icon: 'receipt', note: 'Saídas registradas' }} index={1} />
            <StatCard metric={{ label: 'Contas a pagar', value: formatMoney(finance.payablePendingCents || 0), icon: 'alert', note: 'Pendências do período', warning: (finance.payablePendingCents || 0) > 0 }} index={2} />
            <StatCard metric={{ label: 'Vencidos', value: formatMoney(finance.overdueCents || 0), icon: 'alert', note: 'Pendências em atraso', warning: (finance.overdueCents || 0) > 0 }} index={3} />
          </section>

          <section className="panel product-list-panel">
            <div className="panel-heading panel-heading--compact"><div><h2>Produtos vendidos</h2><p>{data.products.length} produtos no período</p></div></div>
            {data.products.length === 0 ? <div className="empty-state"><strong>Nenhum produto vendido</strong><p>Não há vendas concluídas neste período.</p></div> : (
              <div className="table-scroll"><table className="seller-table"><thead><tr><th>PRODUTO</th><th>NCM</th><th>QUANTIDADE</th><th>FATURAMENTO</th><th>TRIBUTOS APROX.</th></tr></thead><tbody>{data.products.map((item) => <tr key={item.productId}><td>{item.name}</td><td>{item.ncm || '—'}</td><td>{formatQuantity(item.quantity)}</td><td>{formatMoney(item.revenueCents)}</td><td>{formatMoney(item.taxCents)}</td></tr>)}</tbody></table></div>
            )}
          </section>

          <section className="panel product-list-panel">
            <div className="panel-heading panel-heading--compact"><div><h2>Posição atual de estoque</h2><p>{data.stock.filter((item) => item.low).length} produtos em nível baixo</p></div></div>
            {data.stock.length === 0 ? <div className="empty-state"><strong>Estoque vazio</strong><p>Cadastre produtos para acompanhar o saldo.</p></div> : (
              <div className="table-scroll"><table className="seller-table"><thead><tr><th>PRODUTO</th><th>NCM</th><th>SALDO</th><th>MÍNIMO</th><th>SITUAÇÃO</th></tr></thead><tbody>{data.stock.map((item) => <tr key={item.id}><td>{item.name}</td><td>{item.ncm || '—'}</td><td>{formatQuantity(item.stock)}</td><td>{formatQuantity(item.minStock)}</td><td><span className={`stock-status${item.low ? ' stock-status--low' : ''}`}><i />{item.low ? 'Baixo' : 'Normal'}</span></td></tr>)}</tbody></table></div>
            )}
          </section>
        </>
      )}
    </div>
  )
}

export default ReportsPage
