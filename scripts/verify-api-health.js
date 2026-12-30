import 'dotenv/config'
import assert from 'node:assert/strict'

const apiPort = process.env.API_PORT || '3001'
const apiUrl = (process.env.VERIFY_API_URL || `http://127.0.0.1:${apiPort}`).replace(/\/$/, '')
const appOrigin = (process.env.APP_ORIGIN || 'http://localhost:5173').split(',')[0].trim()

async function verifyApi() {
  const healthResponse = await fetch(`${apiUrl}/api/health`)
  assert.equal(healthResponse.status, 200, 'API ou PostgreSQL não está saudável.')

  const health = await healthResponse.json()
  assert.equal(health.status, 'ok')

  const sessionResponse = await fetch(`${apiUrl}/api/auth/session`, {
    headers: { Origin: appOrigin },
  })
  assert.equal(sessionResponse.status, 200)

  const session = await sessionResponse.json()
  assert.ok(Object.prototype.hasOwnProperty.call(session, 'user'))

  console.log('API, PostgreSQL e sessão pública verificados.')
}

verifyApi().catch((error) => {
  console.error(`Falha na verificação da API: ${error.message}`)
  process.exitCode = 1
})
