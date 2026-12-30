import Icon from './Icon.jsx'

function StatCard({ metric, index }) {
  return (
    <article className={`stat-card stat-card--${index}`}>
      <div className="stat-topline">
        <span className={`stat-icon stat-icon--${metric.icon}`}><Icon name={metric.icon} size={19} /></span>
        {metric.warning && <span className="stat-warning"><Icon name="alert" size={13} /> Atenção</span>}
      </div>
      <p className="stat-label">{metric.label}</p>
      <strong className="stat-value">{metric.value}</strong>
      <p className="stat-note">{metric.note}</p>
    </article>
  )
}

export default StatCard
