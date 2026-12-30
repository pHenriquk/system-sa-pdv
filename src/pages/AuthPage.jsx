import { useState } from 'react'
import Icon from '../components/Icon.jsx'

function AuthPage({ onAuthenticate }) {
  const resetToken = new URLSearchParams(window.location.search).get('reset') || ''
  const [mode, setMode] = useState(resetToken ? 'reset' : 'login')
  const [form, setForm] = useState({
    name: '',
    companyName: '',
    email: '',
    password: '',
    confirm: '',
    token: resetToken,
  })
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [requestSubmitted, setRequestSubmitted] = useState(false)
  const [resetSubmitted, setResetSubmitted] = useState(false)
  const registration = mode === 'register'
  const resetRequest = mode === 'reset-request'
  const resetting = mode === 'reset'

  function updateField(event) {
    setForm((value) => ({ ...value, [event.target.name]: event.target.value }))
    setError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')

    if (registration && form.password !== form.confirm) {
      setError('As senhas informadas não coincidem.')
      return
    }
    if (resetting && form.password !== form.confirm) {
      setError('As senhas informadas não coincidem.')
      return
    }

    setSubmitting(true)
    try {
      const result = await onAuthenticate(form, mode)
      if (registration && result.status === 'pending') {
        setForm({ name: '', companyName: '', email: '', password: '', confirm: '' })
        setRequestSubmitted(true)
      }
      if (resetRequest) {
        setResetSubmitted(true)
      }
      if (resetting) {
        setResetSubmitted(true)
        window.history.replaceState({}, '', window.location.pathname)
      }
    } catch (authError) {
      setError(authError.message || 'Não foi possível validar sua conta.')
    } finally {
      setSubmitting(false)
    }
  }

  function switchMode(nextMode) {
    setMode(nextMode)
    setError('')
    setForm({ name: '', companyName: '', email: '', password: '', confirm: '', token: nextMode === 'reset' ? resetToken : '' })
  }

  return (
    <main className="auth-screen">
      <section className="auth-card" aria-labelledby="auth-title">
        <div className="auth-brand">
          <span className="brand-mark"><span /></span>
          <span className="brand-copy"><strong>SYSTEM S.A.</strong><small>GESTÃO COMERCIAL</small></span>
        </div>
        {resetSubmitted ? (
          <>
            <h1 id="auth-title">{resetting ? 'Senha redefinida' : 'Verifique seu e-mail'}</h1>
            <p className="auth-success" role="status">
              {resetting
                ? 'Sua senha foi alterada. Entre com a nova senha.'
                : 'Se o e-mail estiver cadastrado e ativo, enviaremos instruções de recuperação.'}
            </p>
            <button className="auth-submit" type="button" onClick={() => {
              setResetSubmitted(false)
              switchMode('login')
            }}>
              Voltar para entrar
            </button>
          </>
        ) : requestSubmitted ? (
          <>
            <h1 id="auth-title">Solicitação enviada</h1>
            <p className="auth-success" role="status">
              A solicitação da empresa foi registrada e aguarda aprovação. Você poderá entrar após a análise.
            </p>
            <button className="auth-submit" type="button" onClick={() => {
              setRequestSubmitted(false)
              switchMode('login')
            }}>
              Voltar para entrar
            </button>
          </>
        ) : (
          <>
            <h1 id="auth-title">
              {registration ? 'Solicitar acesso' : resetting ? 'Redefinir senha' : resetRequest ? 'Recuperar senha' : 'Acesse sua conta'}
            </h1>
            <p className="auth-intro">
              {registration
                ? 'Cadastre sua empresa para análise da equipe SYSTEM S.A.'
                : resetting
                  ? 'Escolha uma nova senha para sua conta.'
                  : resetRequest
                    ? 'Informe o e-mail usado no cadastro.'
                    : 'Entre para continuar no sistema.'}
            </p>
            <form className="auth-form" onSubmit={handleSubmit}>
              {registration && (
                <label className="form-field">
                  <span>Empresa</span>
                  <input
                    name="companyName"
                    autoComplete="organization"
                    maxLength="120"
                    required
                    value={form.companyName}
                    onChange={updateField}
                  />
                </label>
              )}
              {registration && (
                <label className="form-field">
                  <span>Nome do administrador</span>
                  <input
                    name="name"
                    autoComplete="name"
                    maxLength="80"
                    required
                    value={form.name}
                    onChange={updateField}
                  />
                </label>
              )}
              {!resetting && (
              <label className="form-field">
                <span>E-mail</span>
                <input
                  name="email"
                  type="email"
                  autoComplete="username"
                  maxLength="160"
                  required
                  value={form.email}
                  onChange={updateField}
                />
              </label>
              )}
              {!resetRequest && (
              <label className="form-field">
                <span>Senha</span>
                <input
                  name="password"
                  type="password"
                  autoComplete={registration ? 'new-password' : 'current-password'}
                  minLength={registration ? 10 : 1}
                  maxLength="128"
                  required
                  value={form.password}
                  onChange={updateField}
                />
                {(registration || resetting) && <small>Use pelo menos 10 caracteres.</small>}
              </label>
              )}
              {(registration || resetting) && (
                <label className="form-field">
                  <span>Confirme a senha</span>
                  <input
                    name="confirm"
                    type="password"
                    autoComplete="new-password"
                    minLength="10"
                    maxLength="128"
                    required
                    value={form.confirm}
                    onChange={updateField}
                  />
                </label>
              )}
              {error && <p className="auth-error" role="alert">{error}</p>}
              <button className="auth-submit" type="submit" disabled={submitting}>
                <Icon name={registration ? 'users' : 'dashboard'} size={17} />
                {submitting ? 'Aguarde…' : registration ? 'Enviar solicitação' : resetting ? 'Redefinir senha' : resetRequest ? 'Enviar instruções' : 'Entrar'}
              </button>
            </form>
            {!registration && !resetting && (
              <button
                className="auth-switch"
                type="button"
                onClick={() => switchMode(resetRequest ? 'login' : 'reset-request')}
              >
                {resetRequest ? 'Voltar para entrar' : 'Esqueci minha senha'}
              </button>
            )}
            <button
              className="auth-switch"
              type="button"
              onClick={() => switchMode(registration ? 'login' : 'register')}
            >
              {registration ? 'Já tem acesso? Entrar' : 'Sua empresa ainda não tem acesso? Solicitar cadastro'}
            </button>
            <p className="auth-warning">
              Solicitações de novas empresas dependem de aprovação. Após a ativação, produtos e vendas serão compartilhados entre os usuários da empresa.
            </p>
          </>
        )}
      </section>
    </main>
  )
}

export default AuthPage
