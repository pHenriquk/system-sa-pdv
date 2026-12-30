import { formatMoney } from '../../js/utils/format.js'
import Icon from './Icon.jsx'

function linePath(values, width, height, maxValue) {
  const step = width / Math.max(1, values.length - 1)
  const points = values.map((value, index) => ({
    x: index * step,
    y: height - (value / maxValue) * height,
  }))

  return points.reduce((path, point, index) => {
    if (index === 0) return `M ${point.x} ${point.y}`
    const previous = points[index - 1]
    const middle = (previous.x + point.x) / 2
    return `${path} C ${middle} ${previous.y}, ${middle} ${point.y}, ${point.x} ${point.y}`
  }, '')
}

function SalesChart({ days }) {
  const values = days.map((day) => day.totalCents)
  const totalCents = values.reduce((sum, value) => sum + value, 0)
  const maxValue = Math.max(1, ...values)
  const width = 620
  const height = 172
  const mainPath = linePath(values, width, height, maxValue)
  const areaPath = `${mainPath} L ${width} ${height} L 0 ${height} Z`
  const hasSales = totalCents > 0

  return (
    <section className="panel sales-panel">
      <div className="panel-heading">
        <div>
          <div className="panel-title-row"><h2>Vendas dos últimos 7 dias</h2><span className="local-data-tag">SERVIDOR</span></div>
          <p>Valores de vendas concluídas pela empresa</p>
        </div>
      </div>
      <div className="chart-summary"><strong>{formatMoney(totalCents)}</strong><span className="chart-summary-caption">total dos últimos sete dias</span></div>
      {hasSales ? (
        <>
          <div className="chart-wrap">
            <div className="chart-y-labels" aria-hidden="true"><span>{formatMoney(maxValue)}</span><span>{formatMoney(maxValue / 2)}</span><span>R$ 0,00</span></div>
            <svg className="sales-chart" viewBox="0 0 660 220" role="img" aria-label="Gráfico de vendas reais dos últimos sete dias">
              <defs>
                <linearGradient id="sales-area" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="#4598ff" stopOpacity=".22" />
                  <stop offset="100%" stopColor="#4598ff" stopOpacity="0" />
                </linearGradient>
              </defs>
              {[0, 43, 86, 129, 172].map((y) => <line key={y} x1="0" y1={y} x2={width} y2={y} className="chart-grid-line" />)}
              <g transform="translate(0 10)">
                <path d={areaPath} fill="url(#sales-area)" />
                <path d={mainPath} className="chart-line chart-line--main" />
                {values.map((value, index) => {
                  const x = (index / Math.max(1, values.length - 1)) * width
                  const y = height - (value / maxValue) * height
                  return <circle key={days[index].key} cx={x} cy={y} r="3.5" className="chart-point" />
                })}
              </g>
            </svg>
            <div className="chart-x-labels" style={{ '--label-count': days.length }}>
              {days.map((day) => <span key={day.key}>{day.label}</span>)}
            </div>
          </div>
          <div className="chart-legend"><span><i className="legend-dot legend-dot--blue" />Vendas registradas</span></div>
        </>
      ) : (
        <div className="chart-empty-state"><Icon name="chart" size={23} /><strong>Ainda não há vendas</strong><span>Os valores aparecerão aqui após a primeira venda no PDV.</span></div>
      )}
    </section>
  )
}

export default SalesChart
