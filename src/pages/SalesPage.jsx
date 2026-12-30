import { useEffect, useState } from 'react'
import { cancelSale, listSales } from '../services/commerce-api.js'
import { formatDate, formatMoney, formatQuantity } from '../../js/utils/format.js'

const paymentLabels = {
  cash: 'Dinheiro',
  pix: 'PIX',
  credit: 'Cartão de crédito',
  debit: 'Cartão de débito',
}

function SalesPage() {
  const [sales, setSales] = useState([])
  const [loading, setLoading] = useState(true)
  const [busySaleId, setBusySaleId] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    listSales()
      .then((result) => {
        if (active) setSales(result)
      })
      .catch((loadError) => {
        if (active) setError(loadError.message || 'Não foi possível carregar as vendas.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [reload])

  async function handleCancel(sale) {
    if (!window.confirm(`Cancelar a venda #${sale.id.slice(0, 8).toUpperCase()}? O estoque será reposto e o estorno registrado no financeiro.`)) return

    setBusySaleId(sale.id)
    setError('')
    setNotice('')
    try {
      await cancelSale(sale.id)
      setNotice('Venda cancelada. Estoque e financeiro foram estornados.')
      setReload((value) => value + 1)
    } catch (cancelError) {
      setError(cancelError.message || 'Não foi possível cancelar a venda.')
    } finally {
      setBusySaleId(null)
    }
  }

  return (
    <div className="module-page data-page">
      <section className="module-page-heading">
        <div>
          <div className="eyebrow"><span className="live-dot" /> OPERAÇÃO DA EMPRESA</div>
          <h1>Vendas</h1>
          <p>Histórico de vendas registradas e seus respectivos estornos.</p>
        </div>
      </section>

      {error && <p className="page-error" role="alert">{error}</p>}
      {notice && <p className="page-success" role="status">{notice}</p>}

      <section className="panel product-list-panel">
        <div className="panel-heading panel-heading--compact">
          <div><h2>Últimas vendas</h2><p>{formatQuantity(sales.length)} registros recentes</p></div>
        </div>
        {loading ? <p className="empty-inline">Carregando vendas…</p> : sales.length === 0 ? (
          <div className="empty-state"><strong>Nenhuma venda registrada</strong><p>As vendas concluídas no PDV aparecerão aqui.</p></div>
        ) : (
          <div className="table-scroll">
            <table className="seller-table">
              <thead><tr><th>VENDA</th><th>DATA</th><th>VENDEDOR</th><th>ITENS</th><th>PAGAMENTO</th><th>TOTAL</th><th>TRIBUTOS APROX.</th><th>STATUS</th><th>AÇÕES</th></tr></thead>
              <tbody>
                {sales.map((sale) => (
                  <tr key={sale.id}>
                    <td>#{sale.id.slice(0, 8).toUpperCase()}</td>
                    <td>{formatDate(sale.soldAt, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                    <td>{sale.sellerName || 'Não informado'}</td>
                    <td>{formatQuantity(sale.itemCount)}</td>
                    <td>{paymentLabels[sale.paymentMethod] || sale.paymentMethod}</td>
                    <td className="seller-revenue">{formatMoney(sale.totalCents)}</td>
                    <td>{formatMoney(sale.approximateTaxCents || 0)} ({((sale.approximateTaxRateBps || 0) / 100).toFixed(2).replace('.', ',')}%)</td>
                    <td><span className={`stock-status${sale.status === 'cancelled' ? ' sale-status--cancelled' : ''}`}><i />{sale.status === 'cancelled' ? 'Cancelada' : 'Concluída'}</span></td>
                    <td>{sale.status === 'completed' && (
                      <button
                        type="button"
                        className="small-action-button small-action-button--danger"
                        disabled={busySaleId === sale.id}
                        onClick={() => handleCancel(sale)}
                      >
                        {busySaleId === sale.id ? 'Cancelando…' : 'Cancelar'}
                      </button>
                    )}</td>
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

export default SalesPage