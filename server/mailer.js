import nodemailer from 'nodemailer'
import { config } from './config.js'

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;')
}

function getTransport() {
  if (!config.smtp.host || !config.smtp.user || !config.smtp.password) return null

  return nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure,
    auth: {
      user: config.smtp.user,
      pass: config.smtp.password,
    },
  })
}

export async function sendRegistrationThankYou({ to, name, companyName }) {
  const transport = getTransport()
  if (!transport) {
    console.warn('Envio de e-mail desativado: configure SMTP_USER e SMTP_PASSWORD no ambiente.')
    return
  }

  try {
    const safeName = escapeHtml(name)
    const safeCompanyName = escapeHtml(companyName)
    await transport.sendMail({
      from: config.smtp.from,
      to,
      subject: 'Obrigado por cadastrar sua empresa no SYSTEM S.A.',
      text: `Olá, ${name}!\n\nObrigado por solicitar o cadastro da empresa ${companyName} no SYSTEM S.A. Sua solicitação foi recebida e aguarda aprovação da equipe.\n\nAssim que a conta for aprovada, você poderá acessar o sistema com o e-mail informado.\n\nEquipe SYSTEM S.A.`,
      html: `<p>Olá, <strong>${safeName}</strong>!</p><p>Obrigado por solicitar o cadastro da empresa <strong>${safeCompanyName}</strong> no SYSTEM S.A.</p><p>Sua solicitação foi recebida e aguarda aprovação da equipe.</p><p>Assim que a conta for aprovada, você poderá acessar o sistema com o e-mail informado.</p><p>Equipe SYSTEM S.A.</p>`,
    })
  } catch (error) {
    console.error('Não foi possível enviar o e-mail de agradecimento:', error.message)
  }
}
