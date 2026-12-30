import assert from 'node:assert/strict'
import test from 'node:test'
import { getSession } from './auth-api.js'

test('session endpoint accepts an unauthenticated user as a valid response', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => new Response(JSON.stringify({ user: null }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })

  try {
    assert.deepEqual(await getSession(), { user: null })
  } finally {
    globalThis.fetch = originalFetch
  }
})