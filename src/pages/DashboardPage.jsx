import { useEffect, useState } from 'react'
import { getDashboardData } from '../services/commerce-api.js'
import { formatMoney, formatQuantity } from '../../js/utils/format.js'
import BestSellersPanel from '../components/BestSellersPanel.jsx'
import Icon from '../components/Icon.jsx'
import SalesChart from '../components/SalesChart.jsx'
import StatCard from '../components/StatCard.jsx'
import TransactionsPanel from '../components/TransactionsPanel.jsx'

function DashboardPage({ user }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'

  useEffect(() => {
    let active = true
    getDashboardData()
      .then((result) => {
        if (active) setData(result)
      })
      .catch((loadError) => {
        if (active) setError(loadError.message || 'Não foi possível carregar o dashboard do servidor.')
      })
    return () => {
      active = false
    }
  }, [retry])

  if (error) {
    return (
      <section className="dashboard-error" role="alert">
        <Icon name="alert" size={22} />
        <h1>Falha ao carregar o dashboard</h1>
        <p>{error}</p>
        <button type="button" className="secondary-button" onClick={() => {
          setError('')
          setRetry((value) => value + 1)
        }}>Tentar novamente</button>
      </section>
    )
  }

  if (!data) return <div className="app-loading" role="status">Carregando indicadores da empresa…</div>

  const metrics = [
    { label: 'Vendas hoje', value: formatMoney(data.todayTotalCents), icon: 'wallet', note: data.todaySalesCount === 1 ? '1 venda concluída hoje' : `${formatQuantity(data.todaySalesCount)} vendas concluídas hoje` },
    { label: 'Vendas realizadas', value: formatQuantity(data.todaySalesCount), icon: 'receipt', note: 'Quantidade de vendas de hoje' },
    { label: 'Faturamento do mês', value: formatMoney(data.monthTotalCents), icon: 'chart', note: 'Vendas concluídas neste mês' },
    { label: 'Produtos cadastrados', value: formatQuantity(data.productCount), icon: 'box', note: `${formatQuantity(data.lowStockCount)} com estoque baixo`, warning: data.lowStockCount > 0 },
  ]

  return (
    <div className="dashboard-page">
      <section className="welcome-row">
        <div>
          <div className="eyebrow"><span className="live-dot" /> {new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })}</div>
          <h1>{greeting}, {user.name.split(/\s+/)[0]}</h1>
          <p>Resumo atualizado com os dados centralizados da empresa.</p>
        </div>
        <span className="demo-action-note"><Icon name="inventory" size={16} /> Dados centralizados</span>
      </section>

      <div className="local-data-notice"><Icon name="inventory" size={15} /><span>Indicadores calculados a partir dos produtos e das vendas da empresa.</span></div>

      <section className="metrics-grid" aria-label="Indicadores do negócio">
        {metrics.map((metric, index) => <StatCard key={metric.label} metric={metric} index={index} />)}
      </section>

      <section className="insights-grid">
        <SalesChart days={data.lastSevenDays} />
        <aside className="profit-card">
          <div className="profit-card-top"><span className="profit-icon"><Icon name="chart" size={19} /></span><span className="profit-period"><Icon name="calendar" size={14} /> {new Date().toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' })}</span></div>
          <p className="profit-label">Lucro estimado</p>
          <strong className="profit-value">{formatMoney(data.estimatedProfitCents)}</strong>
          <p className="profit-explanation">Total das vendas concluídas menos o custo cadastrado dos itens vendidos.</p>
          <div className="profit-note"><span className="profit-note-dot" />Não inclui despesas, impostos ou outras movimentações.</div>
        </aside>
      </section>

      <section className="details-grid">
        <TransactionsPanel sales={data.recentSales} />
        <BestSellersPanel products={data.bestSellers} />
      </section>
    </div>
  )
}

export default DashboardPage
