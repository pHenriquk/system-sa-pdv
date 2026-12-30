import { formatDate, formatMoney, formatQuantity } from '../../js/utils/format.js'
import Icon from './Icon.jsx'

const paymentLabels = {
  cash: 'Dinheiro',
  pix: 'PIX',
  credit: 'Crédito',
  debit: 'Débito',
}

function TransactionsPanel({ sales }) {
  return (
    <section className="panel transactions-panel">
      <div className="panel-heading panel-heading--compact">
        <div><h2>Vendas recentes</h2><p>Últimas vendas registradas pela empresa</p></div>
        <span className="local-data-tag">SERVIDOR</span>
      </div>
      {sales.length ? (
        <div className="transaction-list">
          {sales.map((sale) => {
            const itemCount = sale.itemCount ?? sale.items?.reduce((sum, item) => sum + item.quantity, 0) ?? 0
            return (
            <div className="transaction-row" key={sale.id}>
              <span className="transaction-avatar"><Icon name="receipt" size={16} /></span>
              <div className="transaction-info"><strong>Venda #{String(sale.id).slice(0, 8).toUpperCase()}</strong><span>{formatDate(sale.soldAt, { hour: '2-digit', minute: '2-digit' })} · {formatQuantity(itemCount)} {itemCount === 1 ? 'item' : 'itens'} · {paymentLabels[sale.paymentMethod]}</span></div>
              <div className="transaction-meta"><strong className="amount-positive">{formatMoney(sale.totalCents)}</strong><span>Concluída</span></div>
            </div>
            )
          })}
        </div>
      ) : (
        <div className="panel-empty-state"><Icon name="receipt" size={21} /><strong>Nenhuma venda registrada</strong><span>As vendas concluídas no PDV aparecerão aqui.</span></div>
      )}
    </section>
  )
}

export default TransactionsPanel
