import { formatMoney, formatQuantity } from '../../js/utils/format.js'
import Icon from './Icon.jsx'

function BestSellersPanel({ products }) {
  return (
    <section className="panel best-sellers-panel">
      <div className="panel-heading panel-heading--compact">
        <div><h2>Produtos mais vendidos</h2><p>Agregado das vendas registradas</p></div>
        <span className="local-data-tag">SERVIDOR</span>
      </div>
      {products.length ? (
        <div className="table-scroll">
          <table className="seller-table">
            <thead><tr><th>PRODUTO</th><th>VENDIDOS</th><th>FATURAMENTO</th><th>ESTOQUE</th></tr></thead>
            <tbody>
              {products.map((product) => (
                <tr key={product.productId}>
                  <td><span className="product-thumb"><Icon name="box" size={17} /></span><span className="product-name">{product.name}<small>{product.category || 'Sem categoria'}</small></span></td>
                  <td>{formatQuantity(product.quantity)}</td>
                  <td className="seller-revenue">{formatMoney(product.revenueCents)}</td>
                  <td><span className={`stock-status${product.stock <= product.minStock ? ' stock-status--low' : ''}`}><i />{formatQuantity(product.stock)}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="panel-empty-state"><Icon name="box" size={21} /><strong>Sem produtos vendidos</strong><span>O ranking será calculado após as primeiras vendas.</span></div>
      )}
    </section>
  )
}

export default BestSellersPanel
