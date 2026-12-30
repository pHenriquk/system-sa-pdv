import { useEffect, useState } from 'react'
import Icon from '../components/Icon.jsx'
import StatCard from '../components/StatCard.jsx'
import { createFinancialEntry, getFinancialData, payFinancialEntry } from '../services/commerce-api.js'
import { formatDate, formatMoney, parseMoneyToCents } from '../../js/utils/format.js'

const emptyEntry = {
  entryType: 'expense',
  amount: '',
  description: '',
  paymentStatus: 'paid',
  dueDate: new Date().toISOString().slice(0, 10),
  paymentMethod: 'cash',
}

function FinancialPage() {
  const [entries, setEntries] = useState([])
  const [summary, setSummary] = useState({})
  const [filter, setFilter] = useState('all')
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState(emptyEntry)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [reload, setReload] = useState(0)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    let active = true
    getFinancialData()
      .then((data) => {
        if (!active) return
        setEntries(data.entries)
        setSummary(data.summary)
        setError('')
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Não foi possível carregar o financeiro.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [reload])

  async function handleSubmit(event) {
    event.preventDefault()
    const amountCents = parseMoneyToCents(form.amount)
    if (amountCents === null || amountCents < 1) {
      setError('Informe um valor válido maior que zero.')
      return
    }

    setSaving(true)
    setError('')
    setSuccess('')
    try {
      await createFinancialEntry({
        entryType: form.entryType,
        amountCents,
        description: form.description,
        paymentStatus: form.paymentStatus,
        dueDate: form.paymentStatus === 'pending' ? form.dueDate : null,
        paymentMethod: form.paymentStatus === 'paid' ? form.paymentMethod : null,
        categoryId: null,
      })
      setSuccess('Lançamento financeiro registrado.')
      setFormOpen(false)
      setForm(emptyEntry)
      setLoading(true)
      setReload((value) => value + 1)
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível registrar o lançamento.')
    } finally {
      setSaving(false)
    }
  }

  async function handlePay(entry) {
    if (!window.confirm(`Confirmar liquidação de "${entry.description}" no valor de ${formatMoney(entry.amountCents)}?`)) return
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      await payFinancialEntry(entry.id, entry.paymentMethod || 'cash')
      setSuccess('Conta liquidada com sucesso.')
      setLoading(true)
      setReload((value) => value + 1)
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível liquidar o lançamento.')
    } finally {
      setSaving(false)
    }
  }

  const visibleEntries = entries.filter((entry) => {
    if (filter === 'all') return true
    if (filter === 'pending') return entry.paymentStatus === 'pending'
    if (filter === 'income') return entry.entryType === 'income'
    return entry.entryType === 'expense'
  })

  const balanceCents = (summary.incomeCents || 0) - (summary.expenseCents || 0)

  return (
    <div className="module-page data-page">
      <section className="module-page-heading">
        <div>
          <div className="eyebrow"><span className="live-dot" /> GESTÃO FINANCEIRA</div>
          <h1>Financeiro</h1>
          <p>Receitas, despesas, contas pendentes e vencimentos.</p>
        </div>
        <button type="button" className="primary-button" onClick={() => { setForm(emptyEntry); setError(''); setSuccess(''); setFormOpen(true) }}>
          <Icon name="plus" size={17} /> Novo lançamento
        </button>
      </section>

      {error && <p className="page-error" role="alert">{error}</p>}
      {success && <p className="page-success" role="status">{success}</p>}

      <section className="metrics-grid product-metrics" aria-label="Resumo financeiro">
        <StatCard metric={{ label: 'Receitas', value: formatMoney(summary.incomeCents || 0), icon: 'wallet', note: 'Lançamentos de entrada' }} index={0} />
        <StatCard metric={{ label: 'Despesas', value: formatMoney(summary.expenseCents || 0), icon: 'receipt', note: 'Compras, estornos e despesas' }} index={1} />
        <StatCard metric={{ label: 'Saldo lançado', value: formatMoney(balanceCents), icon: 'chart', note: 'Receitas menos despesas', warning: balanceCents < 0 }} index={2} />
      </section>

      <section className="metrics-grid product-metrics" aria-label="Pendências financeiras">
        <StatCard metric={{ label: 'A pagar', value: formatMoney(summary.payablePendingCents || 0), icon: 'alert', note: 'Notas e despesas pendentes', warning: (summary.payablePendingCents || 0) > 0 }} index={0} />
        <StatCard metric={{ label: 'A receber', value: formatMoney(summary.receivablePendingCents || 0), icon: 'wallet', note: 'Créditos pendentes' }} index={1} />
        <StatCard metric={{ label: 'Vencidos', value: formatMoney(summary.overdueCents || 0), icon: 'alert', note: 'Pendências em atraso', warning: (summary.overdueCents || 0) > 0 }} index={2} />
      </section>

      {formOpen && (
        <section className="panel product-form-panel" aria-labelledby="financial-entry-title">
          <div className="panel-heading panel-heading--compact">
            <div><h2 id="financial-entry-title">Novo lançamento</h2><p>O lançamento será registrado no caixa financeiro.</p></div>
            <button type="button" className="icon-button" aria-label="Fechar lançamento" onClick={() => setFormOpen(false)}><Icon name="close" size={18} /></button>
          </div>
          <form className="product-form" onSubmit={handleSubmit}>
            <label className="form-field"><span>Tipo *</span><select value={form.entryType} onChange={(event) => setForm((current) => ({ ...current, entryType: event.target.value }))}><option value="expense">Despesa</option><option value="income">Receita</option></select></label>
            <label className="form-field"><span>Valor *</span><input inputMode="decimal" required value={form.amount} onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value }))} placeholder="0,00" /></label>
            <label className="form-field product-field-wide"><span>Descrição *</span><input required maxLength="200" value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} /></label>
            <label className="form-field"><span>Situação *</span><select value={form.paymentStatus} onChange={(event) => setForm((current) => ({ ...current, paymentStatus: event.target.value }))}><option value="paid">Pago/recebido</option><option value="pending">Pendente</option></select></label>
            {form.paymentStatus === 'pending' ? (
              <label className="form-field"><span>Vencimento *</span><input type="date" required value={form.dueDate} onChange={(event) => setForm((current) => ({ ...current, dueDate: event.target.value }))} /></label>
            ) : (
              <label className="form-field"><span>Forma *</span><select value={form.paymentMethod} onChange={(event) => setForm((current) => ({ ...current, paymentMethod: event.target.value }))}><option value="cash">Dinheiro</option><option value="pix">PIX</option><option value="credit">Crédito</option><option value="debit">Débito</option></select></label>
            )}
            <div className="product-form-actions"><button type="button" className="secondary-button" onClick={() => setFormOpen(false)}>Cancelar</button><button type="submit" className="primary-button" disabled={saving}>{saving ? 'Salvando…' : 'Registrar lançamento'}</button></div>
          </form>
        </section>
      )}

      <section className="panel product-list-panel">
        <div className="panel-heading panel-heading--compact">
          <div><h2>Movimentação financeira</h2><p>{visibleEntries.length} lançamentos exibidos</p></div>
          <select aria-label="Filtrar financeiro" value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="all">Todos</option><option value="pending">Pendentes</option><option value="income">Receitas</option><option value="expense">Despesas</option>
          </select>
        </div>
        {loading ? <p className="empty-inline">Carregando financeiro…</p> : visibleEntries.length === 0 ? (
          <div className="empty-state"><strong>Nenhum lançamento neste filtro</strong><p>As vendas, compras e lançamentos manuais aparecerão aqui.</p></div>
        ) : (
          <div className="table-scroll">
            <table className="seller-table">
              <thead><tr><th>DATA</th><th>DESCRIÇÃO</th><th>TIPO</th><th>VENCIMENTO</th><th>VALOR</th><th>SITUAÇÃO</th><th>AÇÃO</th></tr></thead>
              <tbody>{visibleEntries.map((entry) => (
                <tr key={entry.id}>
                  <td>{formatDate(entry.createdAt, { day: '2-digit', month: '2-digit', year: 'numeric' })}</td>
                  <td>{entry.description}</td>
                  <td>{entry.entryType === 'income' ? 'Receita' : 'Despesa'}</td>
                  <td>{entry.dueDate ? formatDate(`${entry.dueDate}T12:00:00`, { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—'}</td>
                  <td>{entry.entryType === 'income' ? '+' : '-'}{formatMoney(entry.amountCents)}</td>
                  <td><span className={`stock-status${entry.paymentStatus === 'pending' ? ' stock-status--low' : ''}`}><i />{entry.paymentStatus === 'pending' ? 'Pendente' : 'Quitado'}</span></td>
                  <td>{entry.paymentStatus === 'pending' ? <button type="button" className="small-action-button" disabled={saving} onClick={() => handlePay(entry)}>Quitar</button> : '—'}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

export default FinancialPage
