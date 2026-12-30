import { randomBytes, randomUUID, createHash, timingSafeEqual } from 'node:crypto'
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import helmet from 'helmet'
import bcrypt from 'bcryptjs'
import { fileURLToPath } from 'node:url'
import { config } from './config.js'
import { createCommerceRouter } from './commerce-router.js'
import { pool } from './database.js'
import { isUuid, parseLogin, parseOrganizationRequest, parsePasswordReset, parsePasswordResetRequest } from './validation.js'
import { sendPasswordReset, sendRegistrationThankYou } from './mailer.js'

const SESSION_COOKIE = 'system_sa_session'
const SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000
const app = express()

if (!config.databaseUrl) {
  throw new Error('Configure DATABASE_URL no arquivo .env antes de iniciar a API.')
}

app.disable('x-powered-by')
app.set('trust proxy', config.trustProxy ? 1 : false)
app.use(helmet())

app.use((request, response, next) => {
  const origin = request.get('origin')
  if (config.appOrigins.includes(origin)) {
    response.setHeader('Access-Control-Allow-Origin', origin)
    response.setHeader('Access-Control-Allow-Credentials', 'true')
    response.setHeader('Vary', 'Origin')
  }
  if (request.method === 'OPTIONS') {
    response.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS')
    response.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization')
    response.sendStatus(204)
    return
  }
  next()
})

app.use(express.json({ limit: '16kb' }))

function requireSameOrigin(request, response, next) {
  if (!config.appOrigins.includes(request.get('origin'))) {
    response.status(403).json({ message: 'Origem da solicitação não permitida.' })
    return
  }
  next()
}

function createLimiter(limit, message) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_request, response) => response.status(429).json({ message }),
  })
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex')
}

function getSessionToken(request) {
  const cookies = request.headers.cookie?.split(';') ?? []
  for (const cookie of cookies) {
    const separator = cookie.indexOf('=')
    if (separator < 0) continue
    const name = cookie.slice(0, separator).trim()
    if (name === SESSION_COOKIE) return cookie.slice(separator + 1).trim()
  }
  return ''
}

function publicUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
  }
}

function authorizePlatformOperator(request, response, next) {
  const expected = config.platformAdminToken
  if (!expected) {
    response.status(503).json({ message: 'A aprovação de empresas não está configurada.' })
    return
  }

  const authorization = request.get('authorization') || ''
  const supplied = authorization.startsWith('Bearer ')
    ? authorization.slice('Bearer '.length)
    : ''
  const expectedBytes = Buffer.from(expected)
  const suppliedBytes = Buffer.from(supplied)
  if (
    expectedBytes.length !== suppliedBytes.length ||
    !timingSafeEqual(expectedBytes, suppliedBytes)
  ) {
    response.status(401).json({ message: 'Acesso administrativo não autorizado.' })
    return
  }
  next()
}

app.get('/api/health', async (_request, response) => {
  try {
    await pool.query('SELECT 1')
    response.json({ status: 'ok' })
  } catch (error) {
    console.error('Health check do PostgreSQL falhou:', error.message)
    response.status(503).json({ status: 'unavailable' })
  }
})

async function findSessionUser(token) {
  const result = await pool.query(
    `SELECT u.id, u.name, u.email, u.role, u.organization_id,
            o.name AS organization_name
     FROM auth_sessions s
     JOIN users u ON u.id = s.user_id
     JOIN organizations o ON o.id = u.organization_id
     WHERE s.token_hash = $1
       AND s.expires_at > NOW()
       AND u.status = 'active'
       AND o.status = 'active'`,
    [sha256(token)],
  )
  return result.rows[0] || null
}

async function requireAuthenticated(request, response, next) {
  const token = getSessionToken(request)
  if (!token) {
    response.status(401).json({ message: 'Entre novamente para continuar.' })
    return
  }

  try {
    const user = await findSessionUser(token)
    if (!user) {
      response.clearCookie(SESSION_COOKIE, {
        httpOnly: true,
        secure: config.production,
        sameSite: config.production ? 'none' : 'lax',
        path: '/',
      })
      response.status(401).json({ message: 'Sua sessão expirou. Entre novamente.' })
      return
    }
    request.auth = user
    next()
  } catch (error) {
    next(error)
  }
}

app.get('/api/auth/session', async (request, response) => {
  const token = getSessionToken(request)
  if (!token) {
    response.json({ user: null })
    return
  }

  const user = await findSessionUser(token)
  if (!user) {
    response.clearCookie(SESSION_COOKIE, {
      httpOnly: true,
      secure: config.production,
      sameSite: config.production ? 'none' : 'lax',
      path: '/',
    })
    response.json({ user: null })
    return
  }
  response.json({ user: publicUser(user) })
})

app.post(
  '/api/auth/organization-requests',
  requireSameOrigin,
  createLimiter(3, 'Muitas solicitações. Tente novamente mais tarde.'),
  async (request, response) => {
    let registration
    try {
      registration = parseOrganizationRequest(request.body)
    } catch (error) {
      response.status(400).json({ message: error.message })
      return
    }

    const passwordHash = await bcrypt.hash(registration.password, 12)
    const organizationId = randomUUID()
    const userId = randomUUID()
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query(
        'INSERT INTO organizations (id, name) VALUES ($1, $2)',
        [organizationId, registration.companyName],
      )
      await client.query(
        `INSERT INTO users (id, organization_id, name, email, password_hash, role)
         VALUES ($1, $2, $3, $4, $5, 'Administrador')`,
        [userId, organizationId, registration.name, registration.email, passwordHash],
      )
      await client.query('COMMIT')
      await sendRegistrationThankYou({
        to: registration.email,
        name: registration.name,
        companyName: registration.companyName,
      })
      response.status(202).json({ status: 'pending' })
    } catch (error) {
      try {
        await client.query('ROLLBACK')
      } catch (rollbackError) {
        console.error('Falha ao cancelar solicitação de empresa:', rollbackError.message)
      }
      if (error.code === '23505') {
        response.status(409).json({ message: 'Já existe um cadastro com esse e-mail.' })
        return
      }
      throw error
    } finally {
      client.release()
    }
  },
)

app.post(
  '/api/auth/login',
  requireSameOrigin,
  createLimiter(8, 'Muitas tentativas de acesso. Tente novamente mais tarde.'),
  async (request, response) => {
    let credentials
    try {
      credentials = parseLogin(request.body)
    } catch (error) {
      response.status(400).json({ message: error.message })
      return
    }

    const result = await pool.query(
      `SELECT u.id, u.name, u.email, u.role, u.password_hash, u.status AS user_status,
              u.organization_id, o.name AS organization_name, o.status AS organization_status
       FROM users u
       JOIN organizations o ON o.id = u.organization_id
       WHERE u.email = $1`,
      [credentials.email],
    )
    const user = result.rows[0]
    if (!user || !(await bcrypt.compare(credentials.password, user.password_hash))) {
      response.status(401).json({ message: 'E-mail ou senha incorretos.' })
      return
    }
    if (user.user_status === 'pending' || user.organization_status === 'pending') {
      response.status(403).json({ message: 'A solicitação da empresa ainda aguarda aprovação.' })
      return
    }
    if (user.user_status !== 'active' || user.organization_status !== 'active') {
      response.status(403).json({ message: 'Esta conta não tem acesso ativo ao sistema.' })
      return
    }

    const token = randomBytes(32).toString('base64url')
    const expiresAt = new Date(Date.now() + SESSION_LIFETIME_MS)
    await pool.query(
      'INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
      [sha256(token), user.id, expiresAt],
    )
    response.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: config.production,
      sameSite: config.production ? 'none' : 'lax',
      path: '/',
      maxAge: SESSION_LIFETIME_MS,
    })
    response.json({ user: publicUser(user) })
  },
)

app.post('/api/auth/logout', requireSameOrigin, async (request, response) => {
  const token = getSessionToken(request)
  if (token) {
    await pool.query('DELETE FROM auth_sessions WHERE token_hash = $1', [sha256(token)])
  }
  response.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    secure: config.production,
    sameSite: config.production ? 'none' : 'lax',
    path: '/',
  })
  response.status(204).end()
})

app.post(
  '/api/auth/password-reset/request',
  requireSameOrigin,
  createLimiter(5, 'Muitas solicitações de recuperação. Tente novamente mais tarde.'),
  async (request, response) => {
    let resetRequest
    try {
      resetRequest = parsePasswordResetRequest(request.body)
    } catch (error) {
      response.status(400).json({ message: error.message })
      return
    }

    const user = await pool.query(
      `SELECT u.id, u.name, u.email
       FROM users u
       JOIN organizations o ON o.id = u.organization_id
       WHERE u.email = $1 AND u.status = 'active' AND o.status = 'active'`,
      [resetRequest.email],
    )
    if (user.rowCount > 0) {
      const token = randomBytes(32).toString('base64url')
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000)
      await pool.query('DELETE FROM password_reset_tokens WHERE user_id = $1', [user.rows[0].id])
      await pool.query(
        'INSERT INTO password_reset_tokens (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
        [sha256(token), user.rows[0].id, expiresAt],
      )
      const appOrigin = config.appOrigins.find((origin) => origin.startsWith('http')) || 'http://127.0.0.1:5173'
      await sendPasswordReset({
        to: user.rows[0].email,
        name: user.rows[0].name,
        resetUrl: `${appOrigin}/?reset=${encodeURIComponent(token)}`,
      })
    }
    response.status(202).json({ message: 'Se o e-mail estiver cadastrado, enviaremos instruções de recuperação.' })
  },
)

app.post(
  '/api/auth/password-reset',
  requireSameOrigin,
  createLimiter(8, 'Muitas tentativas de recuperação. Tente novamente mais tarde.'),
  async (request, response) => {
    let reset
    try {
      reset = parsePasswordReset(request.body)
    } catch (error) {
      response.status(400).json({ message: error.message })
      return
    }

    const tokenHash = sha256(reset.token)
    const result = await pool.query(
      `SELECT user_id FROM password_reset_tokens
       WHERE token_hash = $1 AND expires_at > NOW()`,
      [tokenHash],
    )
    if (result.rowCount === 0) {
      response.status(400).json({ message: 'O link de recuperação expirou ou é inválido.' })
      return
    }

    const passwordHash = await bcrypt.hash(reset.password, 12)
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query('UPDATE users SET password_hash = $2 WHERE id = $1', [result.rows[0].user_id, passwordHash])
      await client.query('DELETE FROM auth_sessions WHERE user_id = $1', [result.rows[0].user_id])
      await client.query('DELETE FROM password_reset_tokens WHERE user_id = $1', [result.rows[0].user_id])
      await client.query('COMMIT')
      response.json({ message: 'Senha redefinida com sucesso.' })
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  },
)

app.get('/api/platform/organizations', authorizePlatformOperator, async (request, response) => {
  const status = request.query.status || 'pending'
  if (!['pending', 'active', 'rejected'].includes(status)) {
    response.status(400).json({ message: 'Status de empresa inválido.' })
    return
  }

  const result = await pool.query(
    `SELECT o.id, o.name, o.status, o.created_at, u.name AS administrator_name, u.email
     FROM organizations o
     JOIN users u ON u.organization_id = o.id AND u.role = 'Administrador'
     WHERE o.status = $1
     ORDER BY o.created_at ASC
     LIMIT 100`,
    [status],
  )
  response.json({ organizations: result.rows })
})

app.patch(
  '/api/platform/organizations/:id',
  authorizePlatformOperator,
  async (request, response) => {
    const { id } = request.params
    const { status } = request.body || {}
    if (!isUuid(id) || !['active', 'rejected'].includes(status)) {
      response.status(400).json({ message: 'Identificador ou decisão de aprovação inválidos.' })
      return
    }

    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const organization = await client.query(
        `UPDATE organizations
         SET status = $2, reviewed_at = NOW()
         WHERE id = $1 AND status = 'pending'
         RETURNING id`,
        [id, status],
      )
      if (organization.rowCount === 0) {
        const existing = await client.query('SELECT status FROM organizations WHERE id = $1', [id])
        await client.query('ROLLBACK')
        if (existing.rowCount === 0) {
          response.status(404).json({ message: 'Solicitação de empresa não encontrada.' })
        } else {
          response.status(409).json({ message: 'A solicitação já foi analisada.' })
        }
        return
      }

      await client.query(
        'UPDATE users SET status = $2 WHERE organization_id = $1',
        [id, status === 'active' ? 'active' : 'disabled'],
      )
      await client.query('COMMIT')
      response.json({ id, status })
    } catch (error) {
      try {
        await client.query('ROLLBACK')
      } catch (rollbackError) {
        console.error('Falha ao cancelar revisão da empresa:', rollbackError.message)
      }
      throw error
    } finally {
      client.release()
    }
  },
)

app.use(
  '/api',
  createCommerceRouter({
    requireAuthenticated,
    requireSameOrigin,
  }),
)

if (config.production) {
  const distDirectory = fileURLToPath(new URL('../dist/', import.meta.url))
  app.use(express.static(distDirectory, { index: 'index.html' }))
  app.get('/{*path}', (request, response, next) => {
    if (request.path.startsWith('/api/')) {
      next()
      return
    }
    response.sendFile(fileURLToPath(new URL('../dist/index.html', import.meta.url)))
  })
}

app.use((error, _request, response, next) => {
  if (error.statusCode) {
    response.status(error.statusCode).json({ message: error.message })
    return
  }
  if (error.status === 400) {
    response.status(400).json({ message: 'A solicitação contém JSON inválido.' })
    return
  }
  console.error('Erro na API:', error)
  if (response.headersSent) {
    next(error)
    return
  }
  response.status(500).json({ message: 'Ocorreu um erro interno. Tente novamente.' })
})

const server = app.listen(config.port, config.host, () => {
  console.log(`API SYSTEM S.A. disponível em http://${config.host}:${config.port}`)
})

server.on('error', (error) => {
  console.error('Falha ao iniciar a API:', error.message)
  process.exitCode = 1
})

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => {
      pool.end().then(() => process.exit(0))
    })
  })
}
