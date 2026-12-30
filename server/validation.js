const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function requiredText(value, label, maxLength) {
  if (typeof value !== 'string') {
    throw new Error(`Informe ${label}.`)
  }

  const text = value.trim()
  if (!text || text.length > maxLength) {
    throw new Error(`Informe ${label} com até ${maxLength} caracteres.`)
  }
  return text
}

function normalizedEmail(value) {
  const email = requiredText(value, 'um e-mail válido', 160).toLowerCase()
  if (!EMAIL_PATTERN.test(email)) {
    throw new Error('Informe um endereço de e-mail válido.')
  }
  return email
}

function validPassword(value) {
  if (typeof value !== 'string' || value.length < 10 || value.length > 128) {
    throw new Error('A senha deve ter entre 10 e 128 caracteres.')
  }
  if (Buffer.byteLength(value, 'utf8') > 72) {
    throw new Error('A senha não pode exceder 72 bytes em UTF-8.')
  }
  return value
}

export function parseOrganizationRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new Error('Informe os dados da empresa e do administrador.')
  }

  return {
    name: requiredText(body.name, 'o nome do administrador', 80),
    companyName: requiredText(body.companyName, 'o nome da empresa', 120),
    email: normalizedEmail(body.email),
    password: validPassword(body.password),
  }
}

export function parseLogin(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new Error('Informe seu e-mail e sua senha.')
  }

  const password = body.password
  if (typeof password !== 'string' || !password || password.length > 128) {
    throw new Error('Informe um e-mail e uma senha válidos.')
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('A senha não pode exceder 72 bytes em UTF-8.')
  }

  return {
    email: normalizedEmail(body.email),
    password,
  }
}

export function isUuid(value) {
  return typeof value === 'string' && UUID_PATTERN.test(value)
}

export function parsePasswordResetRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new Error('Informe seu e-mail.')
  }
  return { email: normalizedEmail(body.email) }
}

export function parsePasswordReset(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new Error('Informe o código e a nova senha.')
  }
  if (typeof body.token !== 'string' || !body.token) {
    throw new Error('O link de recuperação é inválido.')
  }
  return { token: body.token, password: validPassword(body.password) }
}
