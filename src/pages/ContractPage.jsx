import { useEffect, useRef, useState } from 'react'
import Icon from '../components/Icon.jsx'
import { getOrganizationSettings } from '../services/commerce-api.js'

const STORAGE_KEY = 'system-sa-digital-contract'

const initialContract = {
  contractorName: '',
  contractorCnpj: '',
  contractorAddress: '',
  contractorEmail: '',
  contractorPhone: '',
  clientName: '',
  clientDocument: '',
  clientAddress: '',
  clientResponsible: '',
  clientEmail: '',
  clientPhone: '',
  plan: 'Essencial',
  dueDay: '',
  forumCity: '',
  forumState: '',
  local: '',
  date: new Date().toISOString().slice(0, 10),
  contractorRepresentative: '',
  contractorCpf: '',
  clientRepresentative: '',
  witness1: '',
  witness1Cpf: '',
  witness2: '',
  witness2Cpf: '',
  accepted: false,
  signedAt: '',
  contractId: '',
}

function SignaturePad({ label, value, onChange, disabled }) {
  const canvasRef = useRef(null)
  const drawing = useRef(false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    canvas.width = Math.max(300, Math.floor(rect.width * window.devicePixelRatio))
    canvas.height = Math.floor(120 * window.devicePixelRatio)
    const context = canvas.getContext('2d')
    context.scale(window.devicePixelRatio, window.devicePixelRatio)
    context.strokeStyle = '#101827'
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, rect.width, 120)
    context.lineWidth = 1.8
    context.lineCap = 'round'
    context.lineJoin = 'round'
  }, [])

  function point(event) {
    const rect = canvasRef.current.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  function start(event) {
    if (disabled) return
    event.preventDefault()
    event.currentTarget.setPointerCapture?.(event.pointerId)
    drawing.current = true
    const context = canvasRef.current.getContext('2d')
    const { x, y } = point(event)
    context.beginPath()
    context.moveTo(x, y)
  }

  function move(event) {
    if (!drawing.current || disabled) return
    event.preventDefault()
    const context = canvasRef.current.getContext('2d')
    const { x, y } = point(event)
    context.lineTo(x, y)
    context.stroke()
  }

  function finish() {
    if (!drawing.current) return
    drawing.current = false
    onChange(canvasRef.current.toDataURL('image/png'))
  }

  function clear() {
    const canvas = canvasRef.current
    const context = canvas.getContext('2d')
    context.clearRect(0, 0, canvas.width, canvas.height)
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    onChange('')
  }

  return (
    <div className="contract-signature">
      <span>{label}</span>
      <canvas
        ref={canvasRef}
        className={disabled ? 'signature-canvas signature-canvas--disabled' : 'signature-canvas'}
        width="600"
        height="120"
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerLeave={finish}
        aria-label={`Área para assinatura: ${label}`}
      />
      {value && <img className="signature-preview" src={value} alt={`Assinatura de ${label}`} />}
      <button type="button" className="signature-clear" onClick={clear} disabled={disabled}>Limpar assinatura</button>
    </div>
  )
}

function formatDate(value) {
  if (!value) return '____ / ____ / __________'
  const [year, month, day] = value.split('-')
  return `${day} / ${month} / ${year}`
}

function ContractPage({ user }) {
  const [contract, setContract] = useState(initialContract)
  const [contractorSignature, setContractorSignature] = useState('')
  const [clientSignature, setClientSignature] = useState('')
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')
  const [signed, setSigned] = useState(false)

  useEffect(() => {
    let active = true
    getOrganizationSettings()
      .then((settings) => {
        if (!active) return
        const address = [settings.street, settings.addressNumber, settings.complement, settings.district, settings.city, settings.state, settings.postalCode]
          .filter(Boolean).join(', ')
        setContract((current) => ({
          ...current,
          contractorName: settings.name || 'SYSTEM S.A. - Gestão Comercial',
          contractorCnpj: settings.cnpj || '',
          contractorAddress: address,
          contractorEmail: settings.email || '',
          contractorPhone: settings.phone || '',
          contractorRepresentative: user?.name || '',
        }))
      })
      .catch(() => {})
      .finally(async () => {
        if (!active) return
        try {
          const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
          if (saved?.contract) setContract(saved.contract)
          if (saved?.contractorSignature) setContractorSignature(saved.contractorSignature)
          if (saved?.clientSignature) setClientSignature(saved.clientSignature)
          if (saved?.signed) setSigned(true)
        } catch {
          // Mantém o contrato vazio quando não houver dados válidos no navegador.
        }
        setLoading(false)
      })
    return () => { active = false }
  }, [user])

  useEffect(() => {
    if (loading) return
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ contract, contractorSignature, clientSignature, signed }))
  }, [contract, contractorSignature, clientSignature, signed, loading])

  function update(event) {
    const { name, value, type, checked } = event.target
    setContract((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }))
  }

  function signContract() {
    if (!contract.accepted) {
      setMessage('Confirme a declaração de ciência e concordância antes de assinar.')
      return
    }
    if (!contractorSignature || !clientSignature) {
      setMessage('Complete as duas áreas de assinatura antes de finalizar.')
      return
    }
    const id = contract.contractId || `SSA-${Date.now().toString(36).toUpperCase()}`
    setContract((current) => ({ ...current, contractId: id, signedAt: new Date().toISOString() }))
    setSigned(true)
    setMessage(`Contrato ${id} finalizado e salvo neste navegador.`)
  }

  function resetContract() {
    setContract(initialContract)
    setContractorSignature('')
    setClientSignature('')
    setSigned(false)
    setMessage('')
  }

  const planPrice = contract.plan === 'Profissional'
    ? 'R$ 149,90/mês'
    : contract.plan === 'Empresarial'
      ? 'R$ 249,90/mês'
      : 'R$ 79,90/mês'

  return (
    <div className="module-page contract-page">
      <section className="module-page-heading contract-heading">
        <div>
          <div className="eyebrow"><span className="live-dot" /> CONTRATO DIGITAL</div>
          <h1>Contrato de licenciamento</h1>
          <p>Preencha os dados, revise as cláusulas e assine as duas partes.</p>
        </div>
        <div className="contract-actions">
          <button type="button" className="secondary-button" onClick={resetContract}>Novo contrato</button>
          <button type="button" className="primary-button" onClick={() => window.print()}><Icon name="download" size={17} /> Imprimir / PDF</button>
        </div>
      </section>

      {message && <p className={signed ? 'page-success' : 'page-error'} role="status">{message}</p>}

      <div className="contract-layout">
        <section className="panel contract-form-panel" aria-label="Dados do contrato">
          {loading ? <p className="empty-inline">Carregando dados da empresa…</p> : (
            <>
              <div className="panel-heading"><div><h2>Dados das partes</h2><p>Os campos vazios serão exibidos como linhas no documento.</p></div></div>
              <div className="contract-form">
                <div className="contract-section-title">Contratada</div>
                <label className="form-field product-field-wide"><span>Razão social</span><input name="contractorName" value={contract.contractorName} onChange={update} /></label>
                <label className="form-field"><span>CNPJ</span><input name="contractorCnpj" value={contract.contractorCnpj} onChange={update} /></label>
                <label className="form-field"><span>Telefone</span><input name="contractorPhone" value={contract.contractorPhone} onChange={update} /></label>
                <label className="form-field product-field-wide"><span>Endereço</span><input name="contractorAddress" value={contract.contractorAddress} onChange={update} /></label>
                <label className="form-field product-field-wide"><span>E-mail</span><input name="contractorEmail" type="email" value={contract.contractorEmail} onChange={update} /></label>

                <div className="contract-section-title">Contratante</div>
                <label className="form-field product-field-wide"><span>Nome / razão social *</span><input name="clientName" required value={contract.clientName} onChange={update} /></label>
                <label className="form-field"><span>CPF / CNPJ *</span><input name="clientDocument" required value={contract.clientDocument} onChange={update} /></label>
                <label className="form-field"><span>Responsável</span><input name="clientResponsible" value={contract.clientResponsible} onChange={update} /></label>
                <label className="form-field product-field-wide"><span>Endereço</span><input name="clientAddress" value={contract.clientAddress} onChange={update} /></label>
                <label className="form-field"><span>E-mail</span><input name="clientEmail" type="email" value={contract.clientEmail} onChange={update} /></label>
                <label className="form-field"><span>Telefone / WhatsApp</span><input name="clientPhone" value={contract.clientPhone} onChange={update} /></label>

                <div className="contract-section-title">Plano e validade</div>
                <label className="form-field product-field-wide"><span>Plano contratado *</span><select name="plan" value={contract.plan} onChange={update}><option>Essencial</option><option>Profissional</option><option>Empresarial</option></select></label>
                <label className="form-field"><span>Dia de vencimento</span><input name="dueDay" type="number" min="1" max="31" value={contract.dueDay} onChange={update} /></label>
                <label className="form-field"><span>Data do contrato</span><input name="date" type="date" value={contract.date} onChange={update} /></label>
                <label className="form-field"><span>Local</span><input name="local" value={contract.local} onChange={update} /></label>
                <label className="form-field"><span>Comarca</span><input name="forumCity" value={contract.forumCity} onChange={update} /></label>
                <label className="form-field"><span>Estado</span><input name="forumState" maxLength="2" value={contract.forumState} onChange={update} /></label>

                <div className="contract-section-title">Representantes e testemunhas</div>
                <label className="form-field"><span>Representante da contratada</span><input name="contractorRepresentative" value={contract.contractorRepresentative} onChange={update} /></label>
                <label className="form-field"><span>CPF do representante</span><input name="contractorCpf" value={contract.contractorCpf} onChange={update} /></label>
                <label className="form-field"><span>Representante do cliente</span><input name="clientRepresentative" value={contract.clientRepresentative} onChange={update} /></label>
                <label className="form-field"><span>Testemunha 1</span><input name="witness1" value={contract.witness1} onChange={update} /></label>
                <label className="form-field"><span>CPF testemunha 1</span><input name="witness1Cpf" value={contract.witness1Cpf} onChange={update} /></label>
                <label className="form-field"><span>Testemunha 2</span><input name="witness2" value={contract.witness2} onChange={update} /></label>
                <label className="form-field"><span>CPF testemunha 2</span><input name="witness2Cpf" value={contract.witness2Cpf} onChange={update} /></label>

                <div className="contract-signing product-field-wide">
                  <label className="contract-accept"><input type="checkbox" name="accepted" checked={contract.accepted} onChange={update} disabled={signed} /> Declaro que li e concordo com todas as cláusulas deste contrato.</label>
                  <div className="contract-signature-grid">
                    <SignaturePad label="Contratada" value={contractorSignature} onChange={setContractorSignature} disabled={signed} />
                    <SignaturePad label="Contratante" value={clientSignature} onChange={setClientSignature} disabled={signed} />
                  </div>
                  <button type="button" className="primary-button" onClick={signContract} disabled={signed}>{signed ? 'Contrato assinado' : 'Finalizar assinatura digital'}</button>
                </div>
              </div>
            </>
          )}
        </section>

        <article className="contract-document" id="contract-document">
          <header className="contract-document-header">
            <div className="contract-brand">SYSTEM S.A.</div>
            <div><strong>GESTÃO COMERCIAL</strong><span>Contrato particular de licenciamento</span></div>
          </header>

          <h2>CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE LICENCIAMENTO DE SOFTWARE</h2>

          <p>Pelo presente instrumento particular, as partes abaixo identificadas:</p>

          <div className="contract-parties">
            <div><h3>CONTRATADA</h3><p><strong>Razão social:</strong> {contract.contractorName || '____________________________________'}</p><p><strong>CNPJ:</strong> {contract.contractorCnpj || '____________________________________'}</p><p><strong>Endereço:</strong> {contract.contractorAddress || '____________________________________'}</p><p><strong>E-mail:</strong> {contract.contractorEmail || '____________________________________'} <strong>Telefone:</strong> {contract.contractorPhone || '____________________________________'}</p></div>
            <div><h3>CONTRATANTE (CLIENTE)</h3><p><strong>Nome/Razão Social:</strong> {contract.clientName || '____________________________________'}</p><p><strong>CPF/CNPJ:</strong> {contract.clientDocument || '____________________________________'}</p><p><strong>Endereço:</strong> {contract.clientAddress || '____________________________________'}</p><p><strong>Responsável:</strong> {contract.clientResponsible || '____________________________________'}</p><p><strong>E-mail:</strong> {contract.clientEmail || '____________________________________'} <strong>Telefone:</strong> {contract.clientPhone || '____________________________________'}</p></div>
          </div>

          <p>Resolvem celebrar o presente Contrato de Prestação de Serviços de Licenciamento de Software, conforme as cláusulas seguintes.</p>

          <h3>CLÁUSULA 1ª – DO OBJETO</h3>
          <p>1.1. O presente contrato tem como objeto a disponibilização do sistema <strong>SYSTEM S.A. – Gestão Comercial</strong>, plataforma destinada ao controle de vendas, produtos, estoque, compras, clientes, fornecedores, financeiro e demais funcionalidades previstas no plano contratado.</p>
          <p>1.2. O acesso será disponibilizado por meio de credenciais individuais de usuário.</p>
          <p>1.3. O sistema poderá ser utilizado por computador, tablet ou celular, conforme compatibilidade técnica e disponibilidade das funcionalidades.</p>

          <h3>CLÁUSULA 2ª – DO PERÍODO DE TESTE GRATUITO</h3>
          <p>2.1. O CONTRATANTE terá direito a um período de teste gratuito de <strong>7 (sete) dias</strong>, contado a partir da liberação do acesso.</p>
          <p>2.2. Durante esse período, o CONTRATANTE poderá experimentar as funcionalidades disponíveis.</p>
          <p>2.3. Ao término dos 7 dias, o CONTRATANTE decidirá livremente se deseja contratar o serviço.</p>
          <p>2.4. A contratação não será automática. Caso não queira continuar, deverá apenas comunicar sua decisão, sem cobrança de mensalidade pelo período de teste.</p>

          <h3>CLÁUSULA 3ª – DA CONFIRMAÇÃO DA CONTRATAÇÃO E PAGAMENTO INICIAL</h3>
          <p>3.1. Após o período de teste, caso o CONTRATANTE decida continuar, deverá confirmar a contratação e assinar este instrumento.</p>
          <p>3.2. Na confirmação da contratação, será realizado o pagamento inicial único de <strong>R$ 1.000,00 (mil reais)</strong>.</p>
          <p>3.3. O valor inicial inclui o primeiro mês de utilização no plano Essencial.</p>
          <p>3.4. A partir do mês seguinte à contratação, o CONTRATANTE pagará a mensalidade do plano escolhido.</p>
          <p>3.5. O pagamento inicial não representa uma mensalidade adicional recorrente.</p>
          <p>3.6. Caso seja escolhido plano superior no primeiro mês, eventuais diferenças deverão ser registradas por escrito antes da liberação desse plano.</p>

          <h3>CLÁUSULA 4ª – DOS PLANOS E VALORES</h3>
          <p><strong>O CONTRATANTE declarou a escolha do plano {contract.plan} – {planPrice}.</strong></p>
          <ul>
            <li><strong>Essencial – R$ 79,90/mês:</strong> até 15 usuários, até 5.000 produtos, PDV, cadastro de produtos, estoque, categorias, compras/XML, clientes, fornecedores e financeiro básico.</li>
            <li><strong>Profissional – R$ 149,90/mês:</strong> até 15 usuários, produtos sem limite previsto, todas as funcionalidades do Essencial, relatórios comerciais e módulos comerciais completos.</li>
            <li><strong>Empresarial – R$ 249,90/mês:</strong> até 15 usuários, produtos sem limite previsto, todas as funcionalidades, suporte prioritário e integrações/implantação mediante negociação prévia.</li>
          </ul>
          <p>4.5. O plano escolhido será referência para cobranças a partir do mês seguinte ao pagamento inicial.</p>
          <p>4.6. Todos os planos possuem limite de até 15 usuários por empresa. A criação de acessos adicionais dependerá de autorização e negociação específica.</p>

          <h3>CLÁUSULA 5ª – DA COBRANÇA E DO VENCIMENTO</h3>
          <p>5.1. A mensalidade será cobrada mensalmente conforme o plano escolhido.</p>
          <p>5.2. O primeiro pagamento mensal após a contratação ocorrerá no mês seguinte ao pagamento inicial.</p>
          <p>5.3. O vencimento mensal será no dia <strong>{contract.dueDay || '______'}</strong> de cada mês.</p>
          <p>5.4. O pagamento poderá ser realizado por PIX, boleto bancário ou outro meio disponibilizado pela CONTRATADA.</p>
          <p>5.5. Em caso de atraso, poderá ser aplicada multa de 2% sobre o valor devido e juros de mora de 1% ao mês, proporcionais aos dias de atraso.</p>
          <p>5.6. A inadimplência poderá resultar na suspensão temporária do acesso, mediante comunicação prévia e observadas as obrigações legais.</p>

          <h3>CLÁUSULA 6ª – DAS OBRIGAÇÕES DA CONTRATADA</h3>
          <p>A CONTRATADA se obriga a disponibilizar o acesso conforme o plano, manter funcionalidades em condições adequadas, prestar suporte pelos canais informados, adotar medidas razoáveis de segurança, comunicar manutenções programadas e buscar corrigir falhas técnicas conforme sua gravidade e disponibilidade operacional.</p>

          <h3>CLÁUSULA 7ª – DAS OBRIGAÇÕES DO CONTRATANTE</h3>
          <p>O CONTRATANTE deverá efetuar pagamentos nas datas, fornecer informações corretas, manter senhas sob sigilo, não compartilhar acessos indevidamente, utilizar o sistema conforme a legislação, manter equipamentos e internet adequados e comunicar falhas ou suspeitas de acesso indevido.</p>

          <h3>CLÁUSULA 8ª – DA PROTEÇÃO DE DADOS</h3>
          <p>As partes comprometem-se a cumprir a LGPD (Lei nº 13.709/2018). O CONTRATANTE será responsável pela legalidade dos dados inseridos e pela definição de suas finalidades. A CONTRATADA tratará os dados necessários à prestação do serviço conforme instruções legítimas e obrigações legais, adotando medidas técnicas e administrativas razoáveis de proteção e cooperando para atender titulares de dados.</p>

          <h3>CLÁUSULA 9ª – DA DISPONIBILIDADE E MANUTENÇÃO</h3>
          <p>O sistema poderá passar por atualizações, correções e manutenções necessárias. A CONTRATADA não garante disponibilidade ininterrupta em caso de falha de internet, serviços de terceiros, infraestrutura ou eventos fora de seu controle, mas empregará esforços razoáveis para restabelecer o funcionamento de ocorrências sob sua responsabilidade.</p>

          <h3>CLÁUSULA 10ª – DA PROPRIEDADE INTELECTUAL</h3>
          <p>O software, marca, estrutura, código-fonte, identidade visual e elementos de propriedade intelectual pertencem à CONTRATADA ou aos respectivos titulares. Este contrato concede apenas direito de utilização durante a vigência, conforme o plano. É proibido copiar, revender, sublicenciar, modificar, descompilar ou explorar comercialmente o software sem autorização expressa.</p>

          <h3>CLÁUSULA 11ª – DO CANCELAMENTO E ENCERRAMENTO</h3>
          <p>O CONTRATANTE poderá solicitar cancelamento com antecedência mínima de 30 dias. A CONTRATADA poderá encerrar o contrato em caso de descumprimento, inadimplência ou uso indevido, com comunicação prévia e oportunidade de regularização quando cabível. O cancelamento não elimina valores vencidos. Encerrado o contrato, o CONTRATANTE deverá solicitar em até 30 dias suas informações e dados em formato tecnicamente disponível. Após o prazo, os dados poderão ser eliminados, ressalvadas hipóteses legais de conservação.</p>

          <h3>CLÁUSULA 12ª – DAS ALTERAÇÕES DE PLANO</h3>
          <p>O CONTRATANTE poderá solicitar mudança de plano. A alteração dependerá de disponibilidade técnica e confirmação das novas condições comerciais, aplicando-se o novo valor a partir do ciclo acordado.</p>

          <h3>CLÁUSULA 13ª – DAS DISPOSIÇÕES GERAIS</h3>
          <p>Qualquer alteração deverá ser realizada por escrito e aceita pelas partes. A tolerância de uma parte não significará renúncia de direitos. Este contrato poderá ser assinado fisicamente ou por meio eletrônico, desde que seja possível identificar as partes e comprovar sua manifestação de vontade.</p>

          <h3>CLÁUSULA 14ª – DO FORO</h3>
          <p>Fica eleito o foro da comarca de <strong>{contract.forumCity || '____________________'}</strong>, Estado de <strong>{contract.forumState || '____'}</strong>, respeitadas as regras legais de competência e proteção do consumidor.</p>

          <p>E, por estarem de acordo, as partes assinam o presente instrumento.</p>
          <p><strong>Local:</strong> {contract.local || '____________________________________'} &nbsp;&nbsp; <strong>Data:</strong> {formatDate(contract.date)}</p>

          {signed && contract.contractId && (
            <div className="contract-status">
              <strong>CONTRATO ASSINADO DIGITALMENTE</strong>
              <span>ID: {contract.contractId}</span>
              <span>Registrado em: {new Date(contract.signedAt).toLocaleString('pt-BR')}</span>
            </div>
          )}

          <div className="contract-signatures">
            <div>
              {contractorSignature && <img src={contractorSignature} alt="Assinatura da contratada" />}
              <div className="signature-line" />
              <strong>CONTRATADA</strong>
              <span>{contract.contractorName}</span>
              <span>Representante: {contract.contractorRepresentative || '________________________________'}</span>
              <span>CPF: {contract.contractorCpf || '________________________________'}</span>
            </div>
            <div>
              {clientSignature && <img src={clientSignature} alt="Assinatura do contratante" />}
              <div className="signature-line" />
              <strong>CONTRATANTE</strong>
              <span>{contract.clientName || '________________________________'}</span>
              <span>Representante: {contract.clientRepresentative || '________________________________'}</span>
              <span>CPF/CNPJ: {contract.clientDocument || '________________________________'}</span>
            </div>
          </div>

          <div className="contract-witnesses">
            <div><div className="signature-line" /><strong>TESTEMUNHA 1</strong><span>{contract.witness1 || '________________________________'}</span><span>CPF: {contract.witness1Cpf || '________________________________'}</span></div>
            <div><div className="signature-line" /><strong>TESTEMUNHA 2</strong><span>{contract.witness2 || '________________________________'}</span><span>CPF: {contract.witness2Cpf || '________________________________'}</span></div>
          </div>
        </article>
      </div>
    </div>
  )
}

export default ContractPage
