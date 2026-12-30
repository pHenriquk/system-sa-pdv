import { apiRequest } from './api-client.js'

export async function listProducts() {
  const { products } = await apiRequest('/api/products')
  return products
}

export function getStockData() {
  return apiRequest('/api/stock')
}

export async function adjustStock(adjustment) {
  const result = await apiRequest('/api/stock/adjustments', {
    method: 'POST',
    body: adjustment,
  })
  return result.product
}

export async function updateStockAdjustment(id, adjustment) {
  const result = await apiRequest(`/api/stock/adjustments/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: adjustment,
  })
  return result.product
}

export function removeStockAdjustment(id) {
  return apiRequest(`/api/stock/adjustments/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export async function listCategories() {
  const { categories } = await apiRequest('/api/categories')
  return categories
}

export async function saveCategory(category, id = null) {
  const path = id === null ? '/api/categories' : `/api/categories/${encodeURIComponent(id)}`
  const method = id === null ? 'POST' : 'PUT'
  const result = await apiRequest(path, { method, body: category })
  return result.category
}

export function removeCategory(id) {
  return apiRequest(`/api/categories/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export async function listCustomers() {
  const { customers } = await apiRequest('/api/customers')
  return customers
}

export async function saveCustomer(customer, id = null) {
  const path = id === null ? '/api/customers' : `/api/customers/${encodeURIComponent(id)}`
  const method = id === null ? 'POST' : 'PUT'
  const result = await apiRequest(path, { method, body: customer })
  return result.customer
}

export function removeCustomer(id) {
  return apiRequest(`/api/customers/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export function getFinancialData() {
  return apiRequest('/api/financial')
}

export async function createFinancialEntry(entry) {
  const result = await apiRequest('/api/financial', { method: 'POST', body: entry })
  return result.entry
}

export async function payFinancialEntry(id, paymentMethod = null) {
  const result = await apiRequest(`/api/financial/${encodeURIComponent(id)}/pay`, {
    method: 'POST',
    body: { paymentMethod },
  })
  return result.entry
}

export async function listSuppliers() {
  const { suppliers } = await apiRequest('/api/suppliers')
  return suppliers
}

export async function saveSupplier(supplier, id = null) {
  const path = id === null ? '/api/suppliers' : `/api/suppliers/${encodeURIComponent(id)}`
  const method = id === null ? 'POST' : 'PUT'
  const result = await apiRequest(path, { method, body: supplier })
  return result.supplier
}

export function removeSupplier(id) {
  return apiRequest(`/api/suppliers/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export async function getPurchaseDetail(id) {
  const result = await apiRequest(`/api/purchases/${encodeURIComponent(id)}/details`)
  return result.purchase
}

export function getPurchaseXmlUrl(id) {
  return `/api/purchases/${encodeURIComponent(id)}/xml`
}

export async function listPurchases() {
  const { purchases } = await apiRequest('/api/purchases')
  return purchases
}

export async function createPurchase(purchase) {
  const result = await apiRequest('/api/purchases', { method: 'POST', body: purchase })
  return result.purchase
}

export async function importPurchaseXml(xml) {
  const result = await apiRequest('/api/purchases/import-xml', {
    method: 'POST',
    rawBody: xml,
    headers: { 'Content-Type': 'application/xml' },
  })
  return result.purchase
}

export function findProducts(products, searchTerm) {
  const term = searchTerm.trim().toLocaleLowerCase('pt-BR')
  if (!term) return products

  return products.filter((product) =>
    [product.name, product.barcode, product.category]
      .filter(Boolean)
      .some((value) => value.toLocaleLowerCase('pt-BR').includes(term)),
  )
}

export async function saveProduct(product, id = null) {
  const path = id === null ? '/api/products' : `/api/products/${encodeURIComponent(id)}`
  const method = id === null ? 'POST' : 'PUT'
  const result = await apiRequest(path, { method, body: product })
  return result.product
}

export function removeProduct(id) {
  return apiRequest(`/api/products/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export async function finalizeSale(sale) {
  const result = await apiRequest('/api/sales', { method: 'POST', body: sale })
  return result.sale
}

export async function getOrganizationSettings() {
  const { settings } = await apiRequest('/api/settings')
  return settings
}

export async function saveOrganizationSettings(settings) {
  const result = await apiRequest('/api/settings', { method: 'PUT', body: settings })
  return result.settings
}

export async function listOrganizationUsers() {
  const { users } = await apiRequest('/api/users')
  return users
}

export async function saveOrganizationUser(user, id = null) {
  const path = id === null ? '/api/users' : `/api/users/${encodeURIComponent(id)}`
  const method = id === null ? 'POST' : 'PUT'
  const result = await apiRequest(path, { method, body: user })
  return result.user
}

export async function listSales() {
  const { sales } = await apiRequest('/api/sales')
  return sales
}

export async function cancelSale(id) {
  const result = await apiRequest(`/api/sales/${encodeURIComponent(id)}/cancel`, {
    method: 'POST',
    body: {},
  })
  return result.sale
}

export function getReportsData(startDate, endDate) {
  const params = new URLSearchParams()
  if (startDate) params.set('startDate', startDate)
  if (endDate) params.set('endDate', endDate)
  return apiRequest(`/api/reports${params.size ? `?${params}` : ''}`)
}

export function getDashboardData() {
  return apiRequest('/api/dashboard')
}
