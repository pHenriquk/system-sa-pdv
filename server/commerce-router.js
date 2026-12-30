import express from 'express'
import {
  archiveCategory,
  archiveCustomer,
  archiveProduct,
  archiveSupplier,
  adjustStock,
  cancelSale,
  removeStockAdjustment,
  createFinancialEntry,
  createPurchase,
  finalizeSale,
  getFinancialData,
  getDashboardData,
  getReportsData,
  getPurchaseDetail,
  getPurchaseXml,
  getStockData,
  importPurchaseXml,
  listCategories,
  listCustomers,
  listPurchases,
  listProducts,
  listSales,
  listSuppliers,
  payFinancialEntry,
  saveCategory,
  listOrganizationUsers,
  getOrganizationSettings,
  saveOrganizationSettings,
  saveOrganizationUser,
  saveCustomer,
  saveProduct,
  saveSupplier,
  updateStockAdjustment,
} from './commerce-service.js'
import { isUuid } from './validation.js'

export function createCommerceRouter({ requireAuthenticated, requireSameOrigin }) {
  const router = express.Router()
  router.use(requireAuthenticated)

  router.get('/products', async (request, response) => {
    response.json({ products: await listProducts(request.auth.organization_id) })
  })

  router.post('/products', requireSameOrigin, async (request, response) => {
    const product = await saveProduct(
      request.auth.organization_id,
      request.auth.id,
      request.body,
    )
    response.status(201).json({ product })
  })

  router.put('/products/:id', requireSameOrigin, async (request, response) => {
    if (!isUuid(request.params.id)) {
      response.status(400).json({ message: 'Identificador de produto inválido.' })
      return
    }
    const product = await saveProduct(
      request.auth.organization_id,
      request.auth.id,
      request.body,
      request.params.id,
    )
    response.json({ product })
  })

  router.delete('/products/:id', requireSameOrigin, async (request, response) => {
    if (!isUuid(request.params.id)) {
      response.status(400).json({ message: 'Identificador de produto inválido.' })
      return
    }
    await archiveProduct(request.auth.organization_id, request.params.id)
    response.status(204).end()
  })

  router.get('/settings', async (request, response) => {
    if (request.auth.role !== 'Administrador') return response.status(403).json({ message: 'Somente administradores podem acessar as configurações.' })
    response.json({ settings: await getOrganizationSettings(request.auth.organization_id) })
  })

  router.put('/settings', requireSameOrigin, async (request, response) => {
    if (request.auth.role !== 'Administrador') return response.status(403).json({ message: 'Somente administradores podem alterar as configurações.' })
    const settings = await saveOrganizationSettings(request.auth.organization_id, request.body)
    response.json({ settings })
  })

  router.get('/users', async (request, response) => {
    if (request.auth.role !== 'Administrador') return response.status(403).json({ message: 'Somente administradores podem gerenciar usuários.' })
    response.json({ users: await listOrganizationUsers(request.auth.organization_id) })
  })
  router.post('/users', requireSameOrigin, async (request, response) => {
    if (request.auth.role !== 'Administrador') return response.status(403).json({ message: 'Somente administradores podem gerenciar usuários.' })
    const user = await saveOrganizationUser(request.auth.organization_id, request.auth.id, request.body)
    response.status(201).json({ user })
  })
  router.put('/users/:id', requireSameOrigin, async (request, response) => {
    if (request.auth.role !== 'Administrador') return response.status(403).json({ message: 'Somente administradores podem gerenciar usuários.' })
    if (!isUuid(request.params.id)) return response.status(400).json({ message: 'Identificador de usuário inválido.' })
    const user = await saveOrganizationUser(request.auth.organization_id, request.auth.id, request.body, request.params.id)
    response.json({ user })
  })

  router.get('/categories', async (request, response) => {
    response.json({ categories: await listCategories(request.auth.organization_id) })
  })
  router.post('/categories', requireSameOrigin, async (request, response) => {
    const category = await saveCategory(request.auth.organization_id, request.body)
    response.status(201).json({ category })
  })
  router.put('/categories/:id', requireSameOrigin, async (request, response) => {
    if (!isUuid(request.params.id)) return response.status(400).json({ message: 'Identificador de categoria inválido.' })
    const category = await saveCategory(request.auth.organization_id, request.body, request.params.id)
    response.json({ category })
  })
  router.delete('/categories/:id', requireSameOrigin, async (request, response) => {
    if (!isUuid(request.params.id)) return response.status(400).json({ message: 'Identificador de categoria inválido.' })
    await archiveCategory(request.auth.organization_id, request.params.id)
    response.status(204).end()
  })

  router.get('/customers', async (request, response) => {
    response.json({ customers: await listCustomers(request.auth.organization_id) })
  })
  router.post('/customers', requireSameOrigin, async (request, response) => {
    const customer = await saveCustomer(request.auth.organization_id, request.body)
    response.status(201).json({ customer })
  })
  router.put('/customers/:id', requireSameOrigin, async (request, response) => {
    if (!isUuid(request.params.id)) return response.status(400).json({ message: 'Identificador de cliente inválido.' })
    const customer = await saveCustomer(request.auth.organization_id, request.body, request.params.id)
    response.json({ customer })
  })
  router.delete('/customers/:id', requireSameOrigin, async (request, response) => {
    if (!isUuid(request.params.id)) return response.status(400).json({ message: 'Identificador de cliente inválido.' })
    await archiveCustomer(request.auth.organization_id, request.params.id)
    response.status(204).end()
  })

  router.get('/financial', async (request, response) => {
    response.json(await getFinancialData(request.auth.organization_id))
  })

  router.post('/financial', requireSameOrigin, async (request, response) => {
    const entry = await createFinancialEntry(request.auth.organization_id, request.body)
    response.status(201).json({ entry })
  })

  router.post('/financial/:id/pay', requireSameOrigin, async (request, response) => {
    if (!isUuid(request.params.id)) return response.status(400).json({ message: 'Identificador financeiro inválido.' })
    const entry = await payFinancialEntry(request.auth.organization_id, request.params.id, request.body)
    response.json({ entry })
  })

  router.get('/suppliers', async (request, response) => {
    response.json({ suppliers: await listSuppliers(request.auth.organization_id) })
  })

  router.post('/suppliers', requireSameOrigin, async (request, response) => {
    const supplier = await saveSupplier(request.auth.organization_id, request.body)
    response.status(201).json({ supplier })
  })

  router.put('/suppliers/:id', requireSameOrigin, async (request, response) => {
    if (!isUuid(request.params.id)) {
      response.status(400).json({ message: 'Identificador de fornecedor inválido.' })
      return
    }
    const supplier = await saveSupplier(
      request.auth.organization_id,
      request.body,
      request.params.id,
    )
    response.json({ supplier })
  })

  router.delete('/suppliers/:id', requireSameOrigin, async (request, response) => {
    if (!isUuid(request.params.id)) {
      response.status(400).json({ message: 'Identificador de fornecedor inválido.' })
      return
    }
    await archiveSupplier(request.auth.organization_id, request.params.id)
    response.status(204).end()
  })

  router.get('/purchases/:id/details', async (request, response) => {
    if (!isUuid(request.params.id)) return response.status(400).json({ message: 'Identificador da compra inválido.' })
    response.json({ purchase: await getPurchaseDetail(request.auth.organization_id, request.params.id) })
  })

  router.get('/purchases/:id/xml', async (request, response) => {
    if (!isUuid(request.params.id)) return response.status(400).json({ message: 'Identificador da compra inválido.' })
    const document = await getPurchaseXml(request.auth.organization_id, request.params.id)
    response.setHeader('Content-Type', 'application/xml; charset=utf-8')
    response.setHeader('Content-Disposition', `attachment; filename="${document.filename}"`)
    response.send(document.xml)
  })

  router.get('/purchases', async (request, response) => {
    response.json({ purchases: await listPurchases(request.auth.organization_id) })
  })

  router.post('/purchases', requireSameOrigin, async (request, response) => {
    const purchase = await createPurchase(
      request.auth.organization_id,
      request.auth.id,
      request.body,
    )
    response.status(201).json({ purchase })
  })

  router.post(
    '/purchases/import-xml',
    requireSameOrigin,
    express.text({ type: ['application/xml', 'text/xml'], limit: '2mb' }),
    async (request, response) => {
      const purchase = await importPurchaseXml(
        request.auth.organization_id,
        request.auth.id,
        request.body,
      )
      response.status(201).json({ purchase })
    },
  )

  router.get('/reports', async (request, response) => {
    response.json(await getReportsData(request.auth.organization_id, request.query))
  })

  router.get('/stock', async (request, response) => {
    response.json(await getStockData(request.auth.organization_id))
  })

  router.post('/stock/adjustments', requireSameOrigin, async (request, response) => {
    const product = await adjustStock(
      request.auth.organization_id,
      request.auth.id,
      request.body,
    )
    response.status(201).json({ product })
  })

  router.put('/stock/adjustments/:id', requireSameOrigin, async (request, response) => {
    const product = await updateStockAdjustment(
      request.auth.organization_id,
      request.auth.id,
      request.params.id,
      request.body,
    )
    response.json({ product })
  })

  router.delete('/stock/adjustments/:id', requireSameOrigin, async (request, response) => {
    const product = await removeStockAdjustment(
      request.auth.organization_id,
      request.params.id,
    )
    response.json({ product })
  })

  router.post('/sales', requireSameOrigin, async (request, response) => {
    const sale = await finalizeSale(
      request.auth.organization_id,
      request.auth.id,
      request.body,
    )
    response.status(201).json({ sale })
  })

  router.get('/sales', async (request, response) => {
    response.json({ sales: await listSales(request.auth.organization_id) })
  })

  router.post('/sales/:id/cancel', requireSameOrigin, async (request, response) => {
    if (!isUuid(request.params.id)) {
      response.status(400).json({ message: 'Identificador de venda inválido.' })
      return
    }
    const sale = await cancelSale(
      request.auth.organization_id,
      request.auth.id,
      request.params.id,
    )
    response.json({ sale })
  })

  router.get('/dashboard', async (request, response) => {
    response.json(await getDashboardData(request.auth.organization_id))
  })

  return router
}
