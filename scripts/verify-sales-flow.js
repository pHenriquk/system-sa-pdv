import 'dotenv/config'
import assert from 'node:assert/strict'
import { pool } from '../server/database.js'

const email = process.env.VERIFY_EMAIL
const password = process.env.VERIFY_PASSWORD
const productId = process.env.VERIFY_PRODUCT_ID
const confirmed = process.env.VERIFY_SALES_FLOW_CONFIRM === 'YES'
const apiPort = process.env.API_PORT || '3001'
const apiUrl = (process.env.VERIFY_API_URL || `http://127.0.0.1:${apiPort}`).replace(/\/$/, '')
const appOrigin = (process.env.APP_ORIGIN || 'http://localhost:5173').split(',')[0].trim()

if (!confirmed) {
  throw new Error('Defina VERIFY_SALES_FLOW_CONFIRM=YES para autorizar a criação e o cancelamento de uma venda de verificação.')
}
if (!email || !password || !productId || !/^[0-9a-f-]{36}$/i.test(productId)) {
  throw new Error('Defina VERIFY_EMAIL, VERIFY_PASSWORD e um VERIFY_PRODUCT_ID UUID válido.')
}

let sessionCookie = ''

async function request(path, { method = 'GET', body } = {}) {
  const headers = { Origin: appOrigin }
  if (sessionCookie) headers.Cookie = sessionCookie
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  const response = await fetch(`${apiUrl}${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  const text = await response.text()
  let data
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    throw new Error(`${method} ${path} retornou JSON inválido (HTTP ${response.status}).`)
  }
  if (!response.ok) {
    throw new Error(`${method} ${path} falhou (HTTP ${response.status}): ${data?.message || 'sem detalhes'}`)
  }
  return { response, data }
}

async function verifyFlow() {
  let saleId = null
  let cancellationCompleted = false

  try {
    const login = await request('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    })
    const cookie = login.response.headers.get('set-cookie')
    sessionCookie = cookie?.split(';', 1)[0] || ''
    assert.ok(sessionCookie, 'Login não retornou o cookie de sessão esperado.')

    const session = await request('/api/auth/session')
    const organizationId = session.data?.user?.organizationId
    assert.ok(organizationId, 'A sessão autenticada não retornou a empresa.')

    const catalog = await request('/api/products')
    const product = catalog.data.products.find((item) => item.id === productId)
    assert.ok(product, 'O produto informado não está ativo ou não pertence à empresa autenticada.')
    assert.ok(product.stock > 0, 'O produto de verificação precisa ter ao menos uma unidade em estoque.')
    assert.ok(product.priceCents > 0, 'O produto precisa ter preço maior que zero para a venda de verificação.')

    const initialStock = product.stock
    const saleResult = await request('/api/sales', {
      method: 'POST',
      body: {
        items: [{ productId, quantity: 1 }],
        discountCents: 0,
        paymentMethod: 'cash',
        amountReceivedCents: product.priceCents,
      },
    })
    saleId = saleResult.data.sale.id

    const saleDb = await pool.query(
      `SELECT s.status, f.id AS income_id, f.amount_cents, f.entry_type,
              m.quantity_delta, p.stock
       FROM sales s
       JOIN financial_entries f
         ON f.organization_id = s.organization_id AND f.sale_id = s.id
       JOIN sale_items i
         ON i.organization_id = s.organization_id AND i.sale_id = s.id
       JOIN products p
         ON p.organization_id = i.organization_id AND p.id = i.product_id
       JOIN stock_movements m
         ON m.organization_id = s.organization_id AND m.sale_id = s.id
        AND m.product_id = i.product_id AND m.movement_type = 'sale'
       WHERE s.organization_id = $1 AND s.id = $2 AND i.product_id = $3`,
      [organizationId, saleId, productId],
    )
    assert.equal(saleDb.rowCount, 1, 'Venda não gerou exatamente um item, movimento e lançamento de receita.')
    assert.equal(saleDb.rows[0].status, 'completed')
    assert.equal(saleDb.rows[0].entry_type, 'income')
    assert.equal(Number(saleDb.rows[0].amount_cents), saleResult.data.sale.totalCents)
    assert.equal(Number(saleDb.rows[0].quantity_delta), -1)
    assert.equal(Number(saleDb.rows[0].stock), initialStock - 1)

    await request(`/api/sales/${saleId}/cancel`, { method: 'POST', body: {} })
    cancellationCompleted = true

    const cancellationDb = await pool.query(
      `SELECT s.status, p.stock,
              COUNT(DISTINCT m.id) FILTER (WHERE m.movement_type = 'sale')::int AS sale_movements,
              COUNT(DISTINCT m.id) FILTER (WHERE m.movement_type = 'sale_cancel')::int AS cancel_movements,
              COUNT(DISTINCT f.id) FILTER (WHERE f.entry_type = 'income')::int AS incomes,
              COUNT(DISTINCT f.id) FILTER (WHERE f.entry_type = 'expense')::int AS reversals,
              MAX(f.amount_cents) FILTER (WHERE f.entry_type = 'income') AS income_cents,
              MAX(f.amount_cents) FILTER (WHERE f.entry_type = 'expense') AS reversal_cents
       FROM sales s
       JOIN sale_items i ON i.organization_id = s.organization_id AND i.sale_id = s.id
       JOIN products p ON p.organization_id = i.organization_id AND p.id = i.product_id
       LEFT JOIN stock_movements m ON m.organization_id = s.organization_id AND m.sale_id = s.id
       LEFT JOIN financial_entries f ON f.organization_id = s.organization_id AND f.sale_id = s.id
       WHERE s.organization_id = $1 AND s.id = $2 AND i.product_id = $3
       GROUP BY s.id, p.stock`,
      [organizationId, saleId, productId],
    )
    assert.equal(cancellationDb.rowCount, 1)
    const cancelled = cancellationDb.rows[0]
    assert.equal(cancelled.status, 'cancelled')
    assert.equal(Number(cancelled.stock), initialStock)
    assert.equal(cancelled.sale_movements, 1)
    assert.equal(cancelled.cancel_movements, 1)
    assert.equal(cancelled.incomes, 1)
    assert.equal(cancelled.reversals, 1)
    assert.equal(Number(cancelled.income_cents), Number(cancelled.reversal_cents))

    console.log(`Fluxo verificado com sucesso. Venda de teste cancelada: ${saleId}`)
  } finally {
    if (saleId && !cancellationCompleted) {
      try {
        await request(`/api/sales/${saleId}/cancel`, { method: 'POST', body: {} })
      } catch {
        console.error(`Atenção: não foi possível confirmar o cancelamento da venda de verificação ${saleId}.`)
      }
    }
    await pool.end()
  }
}

verifyFlow().catch((error) => {
  console.error(`Falha na verificação do fluxo de vendas: ${error.message}`)
  process.exitCode = 1
})