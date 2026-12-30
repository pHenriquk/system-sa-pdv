import { useEffect, useState } from 'react'
import { getOrganizationSettings, saveOrganizationSettings } from '../services/commerce-api.js'

const emptySettings = {
  name: '', tradeName: '', cnpj: '', stateRegistration: '', email: '', phone: '',
  postalCode: '', street: '', addressNumber: '', complement: '', district: '', city: '', state: '',
  timezone: 'America/Sao_Paulo', receiptTitle: 'SYSTEM S.A.', receiptFooter: 'Obrigado pela preferência!',
  autoPrintReceipt: false,
}

function SettingsPage() {
  const [form, setForm] = useState(emptySettings)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    let active = true
    getOrganizationSettings()
      .then((settings) => { if (active) setForm(settings) })
      .catch((requestError) => { if (active) setError(requestError.message || 'Não foi possível carregar as configurações.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  function updateForm(event) {
    const { name, value, type, checked } = event.target
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }))
  }

  async function saveSettings(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const saved = await saveOrganizationSettings(form)
      setForm(saved)
      setSuccess('Configurações da empresa atualizadas.')
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível salvar as configurações.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="module-page data-page">
      <section className="module-page-heading"><div><div className="eyebrow"><span className="live-dot" /> PREFERÊNCIAS DA EMPRESA</div><h1>Configurações</h1><p>Dados comerciais, identificação do cupom e fuso horário.</p></div></section>
      {error && <p className="page-error" role="alert">{error}</p>}
      {success && <p className="page-success" role="status">{success}</p>}

      {loading ? <p className="empty-inline">Carregando configurações…</p> : (
        <section className="panel product-form-panel" aria-labelledby="settings-title">
          <div className="panel-heading panel-heading--compact"><div><h2 id="settings-title">Dados da empresa</h2><p>Estas informações podem aparecer em documentos internos e cupom.</p></div></div>
          <form className="product-form" onSubmit={saveSettings}>
            <label className="form-field product-field-wide"><span>Razão social / nome *</span><input name="name" required maxLength="120" value={form.name} onChange={updateForm} /></label>
            <label className="form-field"><span>Nome fantasia</span><input name="tradeName" maxLength="120" value={form.tradeName} onChange={updateForm} /></label>
            <label className="form-field"><span>CNPJ</span><input name="cnpj" inputMode="numeric" maxLength="18" value={form.cnpj} onChange={updateForm} placeholder="00.000.000/0000-00" /></label>
            <label className="form-field"><span>Inscrição estadual</span><input name="stateRegistration" maxLength="32" value={form.stateRegistration} onChange={updateForm} /></label>
            <label className="form-field"><span>E-mail</span><input name="email" type="email" maxLength="160" value={form.email} onChange={updateForm} /></label>
            <label className="form-field"><span>Telefone</span><input name="phone" maxLength="32" value={form.phone} onChange={updateForm} /></label>
            <label className="form-field"><span>CEP</span><input name="postalCode" inputMode="numeric" maxLength="9" value={form.postalCode} onChange={updateForm} /></label>
            <label className="form-field product-field-wide"><span>Logradouro</span><input name="street" maxLength="120" value={form.street} onChange={updateForm} /></label>
            <label className="form-field"><span>Número</span><input name="addressNumber" maxLength="20" value={form.addressNumber} onChange={updateForm} /></label>
            <label className="form-field"><span>Complemento</span><input name="complement" maxLength="80" value={form.complement} onChange={updateForm} /></label>
            <label className="form-field"><span>Bairro</span><input name="district" maxLength="80" value={form.district} onChange={updateForm} /></label>
            <label className="form-field"><span>Cidade</span><input name="city" maxLength="80" value={form.city} onChange={updateForm} /></label>
            <label className="form-field"><span>UF</span><input name="state" maxLength="2" value={form.state} onChange={updateForm} /></label>
            <label className="form-field"><span>Fuso horário</span><select name="timezone" value={form.timezone} onChange={updateForm}><option value="America/Sao_Paulo">Brasília - São Paulo</option><option value="America/Manaus">Manaus</option><option value="America/Cuiaba">Cuiabá</option><option value="America/Belem">Belém</option><option value="America/Rio_Branco">Rio Branco</option><option value="America/Fortaleza">Fortaleza</option><option value="America/Recife">Recife</option></select></label>
            <label className="form-field"><span>Título do comprovante</span><input name="receiptTitle" maxLength="120" value={form.receiptTitle} onChange={updateForm} /></label>
            <label className="form-field product-field-wide"><span>Mensagem do comprovante</span><input name="receiptFooter" maxLength="240" value={form.receiptFooter} onChange={updateForm} /></label>
            <label className="form-field product-field-wide"><span><input name="autoPrintReceipt" type="checkbox" checked={Boolean(form.autoPrintReceipt)} onChange={updateForm} /> Abrir comprovante automaticamente após a venda</span></label>
            <div className="product-form-actions"><button type="submit" className="primary-button" disabled={saving}>{saving ? 'Salvando…' : 'Salvar configurações'}</button></div>
          </form>
        </section>
      )}
    </div>
  )
}

export default SettingsPage
