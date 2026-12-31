import { Resend } from 'resend'
import { config } from './config.js'

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;')
}

function getResendClient() {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) return null
  return new Resend(apiKey)
}

function getFromAddress() {
  // Prioriza EMAIL_FROM, depois mantém compatibilidade com config.smtp.from
  return process.env.EMAIL_FROM || config.smtp?.from || 'onboarding@resend.dev'
}

export async function sendRegistrationThankYou({ to, name, companyName }) {
  const resend = getResendClient()
  if (!resend) {
    console.warn('Envio de e-mail desativado: configure RESEND_API_KEY no ambiente.')
    return
  }

  try {
    const safeName = escapeHtml(name)
    const safeCompanyName = escapeHtml(companyName)
    const { error } = await resend.emails.send({
      from: getFromAddress(),
      to: [to],
      subject: 'Obrigado por cadastrar sua empresa no SYSTEM S.A.',
      text: `Olá, ${name}!\n\nObrigado por solicitar o cadastro da empresa ${companyName} no SYSTEM S.A. Sua solicitação foi recebida e aguarda aprovação da equipe.\n\nAssim que a conta for aprovada, você poderá acessar o sistema com o e-mail informado.\n\nEquipe SYSTEM S.A.`,
      html: `<p>Olá, <strong>${safeName}</strong>!</p><p>Obrigado por solicitar o cadastro da empresa <strong>${safeCompanyName}</strong> no SYSTEM S.A.</p><p>Sua solicitação foi recebida e aguarda aprovação da equipe.</p><p>Assim que a conta for aprovada, você poderá acessar o sistema com o e-mail informado.</p><p>Equipe SYSTEM S.A.</p>`,
    })
    if (error) {
      console.error('Não foi possível enviar o e-mail de agradecimento:', error.message || error)
    }
  } catch (error) {
    console.error('Não foi possível enviar o e-mail de agradecimento:', error.message)
  }
}

export async function sendPasswordReset({ to, name, resetUrl }) {
  const resend = getResendClient()
  if (!resend) {
    console.warn('Envio de e-mail desativado: configure RESEND_API_KEY no ambiente.')
    // Fallback: loga o link para não deixar o usuário sem saída em dev
    console.warn('Link de redefinição (fallback):', resetUrl)
    return
  }

  try {
    const safeName = escapeHtml(name)
    const safeResetUrl = escapeHtml(resetUrl)
    const { error } = await resend.emails.send({
      from: getFromAddress(),
      to: [to],
      subject: 'Recuperação de senha - SYSTEM S.A.',
      text: `Olá, ${name}.\n\nUse este link para redefinir sua senha: ${resetUrl}\n\nO link expira em 30 minutos. Se você não solicitou esta alteração, ignore este e-mail.`,
      html: `<p>Olá, <strong>${safeName}</strong>.</p><p>Use o link abaixo para redefinir sua senha:</p><p><a href="${safeResetUrl}">Redefinir senha</a></p><p>O link expira em 30 minutos. Se você não solicitou esta alteração, ignore este e-mail.</p><p>Equipe SYSTEM S.A.</p>`,
    })
    if (error) {
      console.error('Não foi possível enviar o e-mail de recuperação:', error.message || error)
    }
  } catch (error) {
    console.error('Não foi possível enviar o e-mail de recuperação:', error.message)
  }
}