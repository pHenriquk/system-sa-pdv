import 'dotenv/config'

const port = Number(process.env.API_PORT || 3001)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('API_PORT precisa ser um número entre 1 e 65535.')
}

const production = process.env.NODE_ENV === 'production'
const configuredAppOrigins = (process.env.APP_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

let normalizedAppOrigins
try {
  if (configuredAppOrigins.length === 0) throw new Error('No application origins configured.')
  normalizedAppOrigins = configuredAppOrigins.map((origin) => {
    const parsedOrigin = new URL(origin)
    if (parsedOrigin.protocol !== 'http:' && parsedOrigin.protocol !== 'https:') {
      throw new Error('Application origins must use HTTP or HTTPS.')
    }
    return parsedOrigin.origin
  })
} catch {
  throw new Error('APP_ORIGIN precisa ser uma origem HTTP ou HTTPS válida.')
}

const appOrigins = new Set(normalizedAppOrigins)
if (!production) {
  appOrigins.add('http://localhost:5173')
  appOrigins.add('http://127.0.0.1:5173')
}

const platformAdminToken = process.env.PLATFORM_ADMIN_TOKEN || ''
if (production && Buffer.byteLength(platformAdminToken, 'utf8') < 32) {
  throw new Error('Em produção, PLATFORM_ADMIN_TOKEN precisa ter ao menos 32 caracteres.')
}

export const config = {
  host: process.env.HOST || '127.0.0.1',
  port,
  databaseUrl: process.env.DATABASE_URL || '',
  databaseSsl: process.env.DATABASE_SSL === 'true',
  appOrigins: [...appOrigins],
  platformAdminToken,
  production,
  trustProxy: process.env.TRUST_PROXY === 'true',
  smtp: {
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    password: process.env.SMTP_PASSWORD || '',
    from: process.env.SMTP_FROM || process.env.SMTP_USER || '',
  },
}
