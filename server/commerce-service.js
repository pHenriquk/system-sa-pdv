import { randomUUID } from 'node:crypto'
import { pool } from './database.js'
import { isUuid } from './validation.js'
import {
  parseCategoryInput,
  parseCustomerInput,
  parseFinancialEntryInput,
  parseOrganizationSettingsInput,
  parseOrganizationUserInput,
  parseProductInput,
  parsePurchaseInput,
  parseSaleInput,
  parseStockAdjustmentInput,
  parseSupplierInput,
} from './commerce-validation.js'
import { parseNFeXml } from './nfe-xml.js'

const PRODUCT_COLUMNS = `
  id, name, COALESCE(barcode, '') AS barcode, COALESCE(ncm, '') AS ncm, category, cost_cents,
  price_cents, stock, min_stock, version, created_at, updated_at`
const SUPPLIER_COLUMNS = `
  id, name, cnpj, state_registration, email, phone, postal_code, street,
  address_number, complement, district, city, state, active, created_at, updated_at`

function httpError(statusCode, message) {
  const error = new Error(message)
  error.statusCode = statusCode
  return error
}

function safeInteger(value, label) {
  const number = Number(value)
  if (!Number.isSafeInteger(number)) {
    throw new Error(`O valor armazenado para ${label} excede o limite seguro.`)
  }
  return number
}

function mapProduct(row) {
  return {
    id: row.id,
    name: row.name,
    barcode: row.barcode,
    ncm: row.ncm,
    category: row.category,
    costCents: safeInteger(row.cost_cents, 'o custo'),
    priceCents: safeInteger(row.price_cents, 'o preço'),
    stock: safeInteger(row.stock, 'o estoque'),
    minStock: safeInteger(row.min_stock, 'o estoque mínimo'),
    version: safeInteger(row.version, 'a versão do produto'),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  }
}

function mapSupplier(row) {
  return {
    id: row.id,
    name: row.name,
    cnpj: row.cnpj,
    stateRegistration: row.state_registration,
    email: row.email,
    phone: row.phone,
    postalCode: row.postal_code,
    street: row.street,
    addressNumber: row.address_number,
    complement: row.complement,
    district: row.district,
    city: row.city,
    state: row.state,
    active: row.active,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  }
}

async function inTransaction(action) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await action(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    try {
      await client.query('ROLLBACK')
    } catch (rollbackError) {
      console.error('Falha ao cancelar operação comercial:', rollbackError.message)
    }
    throw error
  } finally {
    client.release()
  }
}

function mapBarcodeConflict(error) {
  if (error.code === '23505' && error.constraint === 'products_organization_barcode_unique') {
    throw httpError(409, 'Já existe um produto com este código de barras nesta empresa.')
  }
  throw error
}

export async function listProducts(organizationId) {
  const result = await pool.query(
    `SELECT ${PRODUCT_COLUMNS}
     FROM products
     WHERE organization_id = $1 AND active = TRUE
     ORDER BY name`,
    [organizationId],
  )
  return result.rows.map(mapProduct)
}

export async function listCategories(organizationId) {
  const result = await pool.query(
    `SELECT id, name, active, created_at, updated_at
     FROM categories WHERE organization_id = $1 AND active = TRUE
     ORDER BY name`,
    [organizationId],
  )
  return result.rows.map((row) => ({
    id: row.id,
    name: row.name,
    active: row.active,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  }))
}

export async function saveCategory(organizationId, input, categoryId = null) {
  const category = parseCategoryInput(input)
  try {
    const result = categoryId === null
      ? await pool.query(
          `INSERT INTO categories (id, organization_id, name)
           VALUES ($1, $2, $3)
           RETURNING id, name, active, created_at, updated_at`,
          [randomUUID(), organizationId, category.name],
        )
      : await pool.query(
          `UPDATE categories SET name = $3, updated_at = NOW()
           WHERE organization_id = $1 AND id = $2 AND active = TRUE
           RETURNING id, name, active, created_at, updated_at`,
          [organizationId, categoryId, category.name],
        )
    if (result.rowCount === 0) throw httpError(404, 'A categoria não foi encontrada.')
    const row = result.rows[0]
    return { id: row.id, name: row.name, active: row.active, createdAt: new Date(row.created_at).toISOString(), updatedAt: new Date(row.updated_at).toISOString() }
  } catch (error) {
    if (error.code === '23505') throw httpError(409, 'Já existe uma categoria com este nome nesta empresa.')
    throw error
  }
}

export async function archiveCategory(organizationId, categoryId) {
  const result = await pool.query(
    `UPDATE categories SET active = FALSE, updated_at = NOW()
     WHERE organization_id = $1 AND id = $2 AND active = TRUE
     RETURNING id`,
    [organizationId, categoryId],
  )
  if (result.rowCount === 0) throw httpError(404, 'A categoria não foi encontrada.')
}

export async function listCustomers(organizationId) {
  const result = await pool.query(
    `SELECT * FROM customers
     WHERE organization_id = $1 AND active = TRUE
     ORDER BY name`,
    [organizationId],
  )
  return result.rows.map((row) => ({
    id: row.id,
    name: row.name,
    document: row.document,
    email: row.email,
    phone: row.phone,
    postalCode: row.postal_code,
    street: row.street,
    addressNumber: row.address_number,
    complement: row.complement,
    district: row.district,
    city: row.city,
    state: row.state,
    active: row.active,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  }))
}

export async function saveCustomer(organizationId, input, customerId = null) {
  const customer = parseCustomerInput(input)
  const values = [customer.name, customer.document, customer.email, customer.phone, customer.postalCode,
    customer.street, customer.addressNumber, customer.complement, customer.district, customer.city, customer.state]
  const result = customerId === null
    ? await pool.query(
        `INSERT INTO customers (id, organization_id, name, document, email, phone, postal_code, street,
          address_number, complement, district, city, state)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         RETURNING *`,
        [randomUUID(), organizationId, ...values],
      )
    : await pool.query(
        `UPDATE customers SET name=$3, document=$4, email=$5, phone=$6, postal_code=$7, street=$8,
          address_number=$9, complement=$10, district=$11, city=$12, state=$13, updated_at=NOW()
         WHERE organization_id=$1 AND id=$2 AND active=TRUE
         RETURNING *`,
        [organizationId, customerId, ...values],
      )
  if (result.rowCount === 0) throw httpError(404, 'O cliente não foi encontrado.')
  const row = result.rows[0]
  return { id: row.id, name: row.name, document: row.document, email: row.email, phone: row.phone,
    postalCode: row.postal_code, street: row.street, addressNumber: row.address_number,
    complement: row.complement, district: row.district, city: row.city, state: row.state,
    active: row.active, createdAt: new Date(row.created_at).toISOString(), updatedAt: new Date(row.updated_at).toISOString() }
}

export async function archiveCustomer(organizationId, customerId) {
  const result = await pool.query(
    `UPDATE customers SET active=FALSE, updated_at=NOW()
     WHERE organization_id=$1 AND id=$2 AND active=TRUE RETURNING id`,
    [organizationId, customerId],
  )
  if (result.rowCount === 0) throw httpError(404, 'O cliente não foi encontrado.')
}

export async function getFinancialData(organizationId) {
  const [entriesResult, categoriesResult, summaryResult] = await Promise.all([
    pool.query(
      `SELECT f.id, f.sale_id, f.purchase_id, f.entry_type, f.amount_cents,
              f.payment_method, f.description, f.created_at, f.due_date,
              f.payment_status, f.paid_at, c.name AS category_name
       FROM financial_entries f
       LEFT JOIN financial_categories c
         ON c.organization_id = f.organization_id AND c.id = f.category_id
       WHERE f.organization_id = $1
       ORDER BY COALESCE(f.due_date, f.created_at::date) ASC,
                f.created_at DESC
       LIMIT 300`,
      [organizationId],
    ),
    pool.query(
      `SELECT id, name, entry_type
       FROM financial_categories
       WHERE organization_id = $1 AND active = TRUE
       ORDER BY entry_type, name`,
      [organizationId],
    ),
    pool.query(
      `SELECT
         COALESCE(SUM(amount_cents) FILTER (WHERE entry_type='income'), 0)::bigint AS income_cents,
         COALESCE(SUM(amount_cents) FILTER (WHERE entry_type='expense'), 0)::bigint AS expense_cents,
         COALESCE(SUM(amount_cents) FILTER (WHERE entry_type='expense' AND payment_status='pending'), 0)::bigint AS payable_pending_cents,
         COALESCE(SUM(amount_cents) FILTER (WHERE entry_type='income' AND payment_status='pending'), 0)::bigint AS receivable_pending_cents,
         COALESCE(SUM(amount_cents) FILTER (WHERE entry_type='expense' AND due_date < CURRENT_DATE AND payment_status='pending'), 0)::bigint AS overdue_cents
       FROM financial_entries
       WHERE organization_id = $1`,
      [organizationId],
    ),
  ])

  const entries = entriesResult.rows.map((row) => ({
    id: row.id,
    saleId: row.sale_id,
    purchaseId: row.purchase_id,
    entryType: row.entry_type,
    amountCents: safeInteger(row.amount_cents, 'o valor financeiro'),
    paymentMethod: row.payment_method,
    description: row.description,
    categoryName: row.category_name,
    dueDate: row.due_date ? new Date(row.due_date).toISOString().slice(0, 10) : null,
    paymentStatus: row.payment_status,
    paidAt: row.paid_at ? new Date(row.paid_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
  }))

  const summaryRow = summaryResult.rows[0]
  return {
    entries,
    categories: categoriesResult.rows.map((row) => ({ id: row.id, name: row.name, entryType: row.entry_type })),
    summary: {
      incomeCents: safeInteger(summaryRow.income_cents, 'a receita'),
      expenseCents: safeInteger(summaryRow.expense_cents, 'a despesa'),
      payablePendingCents: safeInteger(summaryRow.payable_pending_cents, 'as contas a pagar'),
      receivablePendingCents: safeInteger(summaryRow.receivable_pending_cents, 'as contas a receber'),
      overdueCents: safeInteger(summaryRow.overdue_cents, 'os vencimentos'),
    },
  }
}

export async function createFinancialEntry(organizationId, input) {
  const entry = parseFinancialEntryInput(input)
  if (entry.categoryId) {
    const category = await pool.query(
      `SELECT id FROM financial_categories
       WHERE organization_id = $1 AND id = $2 AND entry_type = $3 AND active = TRUE`,
      [organizationId, entry.categoryId, entry.entryType],
    )
    if (category.rowCount === 0) throw httpError(409, 'A categoria selecionada não pertence a este tipo de lançamento.')
  }

  const result = await pool.query(
    `INSERT INTO financial_entries
       (id, organization_id, category_id, entry_type, amount_cents, payment_method,
        description, due_date, payment_status, paid_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING id`,
    [randomUUID(), organizationId, entry.categoryId, entry.entryType, entry.amountCents,
      entry.paymentMethod, entry.description, entry.dueDate, entry.paymentStatus,
      entry.paymentStatus === 'paid' ? new Date() : null],
  )
  return { id: result.rows[0].id }
}

export async function payFinancialEntry(organizationId, entryId, input = {}) {
  if (!isUuid(entryId)) throw httpError(400, 'Identificador financeiro inválido.')
  const paymentMethod = input.paymentMethod || null
  if (paymentMethod !== null && !['cash', 'pix', 'credit', 'debit'].includes(paymentMethod)) {
    throw httpError(400, 'Informe uma forma de pagamento válida.')
  }

  return inTransaction(async (client) => {
    const entry = await client.query(
      `SELECT id, entry_type, payment_status
       FROM financial_entries
       WHERE organization_id = $1 AND id = $2
       FOR UPDATE`,
      [organizationId, entryId.toLowerCase()],
    )
    if (entry.rowCount === 0) throw httpError(404, 'O lançamento financeiro não foi encontrado.')
    if (entry.rows[0].payment_status !== 'pending') throw httpError(409, 'Este lançamento já foi pago ou recebido.')

    await client.query(
      `UPDATE financial_entries
       SET payment_status = 'paid', paid_at = NOW(), payment_method = COALESCE($3, payment_method)
       WHERE organization_id = $1 AND id = $2`,
      [organizationId, entryId.toLowerCase(), paymentMethod],
    )
    return { id: entryId.toLowerCase(), paymentStatus: 'paid' }
  })
}

export async function listSuppliers(organizationId) {
  const result = await pool.query(
    `SELECT ${SUPPLIER_COLUMNS}
     FROM suppliers
     WHERE organization_id = $1 AND active = TRUE
     ORDER BY name`,
    [organizationId],
  )
  return result.rows.map(mapSupplier)
}

function mapSupplierConflict(error) {
  if (error.code === '23505' && error.constraint === 'suppliers_organization_cnpj_unique') {
    throw httpError(409, 'Já existe um fornecedor com este CNPJ na empresa.')
  }
  throw error
}

export async function saveSupplier(organizationId, input, supplierId = null) {
  const supplier = parseSupplierInput(input)
  try {
    return await inTransaction(async (client) => {
      const values = [
        organizationId,
        supplier.name,
        supplier.cnpj,
        supplier.stateRegistration,
        supplier.email,
        supplier.phone,
        supplier.postalCode,
        supplier.street,
        supplier.addressNumber,
        supplier.complement,
        supplier.district,
        supplier.city,
        supplier.state,
      ]
      const result = supplierId === null
        ? await client.query(
          `INSERT INTO suppliers
             (id, organization_id, name, cnpj, state_registration, email, phone,
              postal_code, street, address_number, complement, district, city, state)
           VALUES ($14, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
           RETURNING ${SUPPLIER_COLUMNS}`,
          [organizationId, supplier.name, supplier.cnpj, supplier.stateRegistration,
            supplier.email, supplier.phone, supplier.postalCode, supplier.street,
            supplier.addressNumber, supplier.complement, supplier.district,
            supplier.city, supplier.state, randomUUID()],
        )
        : await client.query(
          `UPDATE suppliers
           SET name = $3, cnpj = $4, state_registration = $5, email = $6,
               phone = $7, postal_code = $8, street = $9, address_number = $10,
               complement = $11, district = $12, city = $13, state = $14,
               updated_at = NOW()
           WHERE organization_id = $1 AND id = $2 AND active = TRUE
           RETURNING ${SUPPLIER_COLUMNS}`,
          [organizationId, supplierId, ...values.slice(1)],
        )

      if (result.rowCount === 0) throw httpError(404, 'O fornecedor selecionado não foi encontrado.')
      return mapSupplier(result.rows[0])
    })
  } catch (error) {
    mapSupplierConflict(error)
  }
}

export async function archiveSupplier(organizationId, supplierId) {
  const result = await pool.query(
    `UPDATE suppliers
     SET active = FALSE, updated_at = NOW()
     WHERE organization_id = $1 AND id = $2 AND active = TRUE
     RETURNING id`,
    [organizationId, supplierId],
  )
  if (result.rowCount === 0) throw httpError(404, 'O fornecedor selecionado não foi encontrado.')
}

export async function listPurchases(organizationId) {
  const result = await pool.query(
    `SELECT p.id, p.invoice_number, p.series, p.access_key, p.issued_at,
            p.received_at, p.source, p.subtotal_cents, p.discount_cents,
            p.tax_cents, p.other_charges_cents, p.total_cents,
            s.id AS supplier_id, s.name AS supplier_name,
            f.payment_status, f.due_date,
            (SELECT COUNT(*)::int FROM purchase_items i
             WHERE i.organization_id = p.organization_id AND i.purchase_id = p.id) AS item_count
     FROM purchases p
     JOIN suppliers s ON s.organization_id = p.organization_id AND s.id = p.supplier_id
     JOIN financial_entries f ON f.organization_id = p.organization_id AND f.purchase_id = p.id
     WHERE p.organization_id = $1
     ORDER BY p.received_at DESC
     LIMIT 100`,
    [organizationId],
  )
  return result.rows.map((purchase) => ({
    id: purchase.id,
    invoiceNumber: purchase.invoice_number,
    series: purchase.series,
    accessKey: purchase.access_key?.trim() || '',
    issuedAt: new Date(purchase.issued_at).toISOString().slice(0, 10),
    receivedAt: new Date(purchase.received_at).toISOString(),
    source: purchase.source,
    supplierId: purchase.supplier_id,
    supplierName: purchase.supplier_name,
    itemCount: Number(purchase.item_count),
    subtotalCents: safeInteger(purchase.subtotal_cents, 'o subtotal da compra'),
    discountCents: safeInteger(purchase.discount_cents, 'o desconto da compra'),
    taxCents: safeInteger(purchase.tax_cents, 'os impostos da compra'),
    otherChargesCents: safeInteger(purchase.other_charges_cents, 'os encargos da compra'),
    totalCents: safeInteger(purchase.total_cents, 'o total da compra'),
    paymentStatus: purchase.payment_status,
    dueDate: new Date(purchase.due_date).toISOString().slice(0, 10),
  }))
}

function mapPurchaseConflict(error) {
  if (error.code === '23505' && error.constraint === 'purchases_organization_access_key_unique') {
    throw httpError(409, 'Esta chave de acesso já foi lançada nesta empresa.')
  }
  if (error.code === '23505' && error.constraint === 'purchases_organization_id_supplier_id_invoice_number_series_key') {
    throw httpError(409, 'Esta nota fiscal já foi lançada para o fornecedor e série informados.')
  }
  throw error
}

export async function createPurchase(organizationId, userId, input, source = 'manual', xmlContent = null) {
  const purchase = parsePurchaseInput(input, { allowExplicitLineTotals: source === 'xml' })
  purchase.source = source

  try {
    return await inTransaction(async (client) => {
      const supplierResult = await client.query(
        `SELECT id FROM suppliers
         WHERE organization_id = $1 AND id = $2 AND active = TRUE`,
        [organizationId, purchase.supplierId],
      )
      if (supplierResult.rowCount === 0) throw httpError(404, 'O fornecedor está inativo ou não foi encontrado.')

      const productIds = [...new Set(purchase.items.map((item) => item.productId))].sort()
      const productResult = await client.query(
        `SELECT id, name, barcode, stock
         FROM products
         WHERE organization_id = $1 AND active = TRUE AND id = ANY($2::uuid[])
         ORDER BY id
         FOR UPDATE`,
        [organizationId, productIds],
      )
      if (productResult.rowCount !== productIds.length) {
        throw httpError(409, 'Um dos produtos da nota não está mais disponível.')
      }
      const products = new Map(productResult.rows.map((product) => [product.id, product]))
      const stockByProduct = new Map(productResult.rows.map((product) => [
        product.id,
        safeInteger(product.stock, 'o estoque'),
      ]))
      const purchaseId = randomUUID()

      await client.query(
        `INSERT INTO purchases
           (id, organization_id, supplier_id, user_id, invoice_number, series,
            access_key, issued_at, source, subtotal_cents, discount_cents,
            tax_cents, other_charges_cents, total_cents, xml_content)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
        [
          purchaseId, organizationId, purchase.supplierId, userId,
          purchase.invoiceNumber, purchase.series, purchase.accessKey,
          purchase.issuedAt, source, purchase.subtotalCents, purchase.discountCents,
          purchase.taxCents, purchase.otherChargesCents, purchase.totalCents, xmlContent,
        ],
      )

      for (const item of purchase.items) {
        const product = products.get(item.productId)
        const currentStock = stockByProduct.get(item.productId)
        const nextStock = currentStock + item.quantity
        if (!Number.isSafeInteger(nextStock) || nextStock > 2_147_483_647) {
          throw httpError(409, `A entrada excede o limite de estoque de ${product.name}.`)
        }
        stockByProduct.set(item.productId, nextStock)

        await client.query(
          `INSERT INTO purchase_items
             (id, organization_id, purchase_id, product_id, product_name,
              product_code, barcode, quantity, unit_cost_cents, line_total_cents, tax_cents)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [
            randomUUID(), organizationId, purchaseId, item.productId, product.name,
            item.productCode, item.barcode || product.barcode || '', item.quantity,
            item.unitCostCents, item.lineTotalCents, item.taxCents,
          ],
        )
        await client.query(
          `UPDATE products
           SET stock = $3, cost_cents = $4, version = version + 1, updated_at = NOW()
           WHERE organization_id = $1 AND id = $2`,
          [organizationId, item.productId, nextStock, item.unitCostCents],
        )
        await client.query(
          `INSERT INTO stock_movements
             (id, organization_id, product_id, user_id, purchase_id,
              movement_type, quantity_delta, note)
           VALUES ($1, $2, $3, $4, $5, 'purchase', $6, $7)`,
          [
            randomUUID(), organizationId, item.productId, userId, purchaseId,
            item.quantity, `Entrada NF ${purchase.invoiceNumber}`,
          ],
        )
      }

      await client.query(
        `INSERT INTO financial_entries
           (id, organization_id, purchase_id, supplier_id, entry_type,
            amount_cents, description, due_date, payment_status, paid_at)
         VALUES ($1, $2, $3, $4, 'expense', $5, $6, $7, 'pending', NULL)`,
        [
          randomUUID(), organizationId, purchaseId, purchase.supplierId,
          purchase.totalCents, `Conta a pagar NF ${purchase.invoiceNumber}`, purchase.dueDate,
        ],
      )

      return {
        id: purchaseId,
        invoiceNumber: purchase.invoiceNumber,
        series: purchase.series,
        accessKey: purchase.accessKey || '',
        issuedAt: purchase.issuedAt,
        source,
        supplierId: purchase.supplierId,
        itemCount: purchase.items.length,
        subtotalCents: purchase.subtotalCents,
        discountCents: purchase.discountCents,
        taxCents: purchase.taxCents,
        otherChargesCents: purchase.otherChargesCents,
        totalCents: purchase.totalCents,
        paymentStatus: 'pending',
        dueDate: purchase.dueDate,
      }
    })
  } catch (error) {
    mapPurchaseConflict(error)
  }
}

export async function importPurchaseXml(organizationId, userId, xml) {
  const invoice = parseNFeXml(xml)
  if (!/^\d{14}$/.test(invoice.supplierCnpj)) {
    throw httpError(400, 'O XML não contém um CNPJ de emitente válido.')
  }
  const supplierResult = await pool.query(
    `SELECT id FROM suppliers
     WHERE organization_id = $1 AND cnpj = $2 AND active = TRUE`,
    [organizationId, invoice.supplierCnpj],
  )
  if (supplierResult.rowCount === 0) {
    throw httpError(409, 'Cadastre o fornecedor com o CNPJ do emitente antes de importar esta NF-e.')
  }

  const barcodes = [...new Set(invoice.items.map((item) => item.barcode).filter(Boolean))]
  const productsResult = barcodes.length === 0
    ? { rows: [] }
    : await pool.query(
      `SELECT id, barcode FROM products
       WHERE organization_id = $1 AND active = TRUE AND barcode = ANY($2::varchar[])`,
      [organizationId, barcodes],
    )
  const productByBarcode = new Map(productsResult.rows.map((product) => [product.barcode, product.id]))
  const unlinked = invoice.items.filter((item) => !productByBarcode.has(item.barcode))
  if (unlinked.length > 0) {
    const names = unlinked.map((item) => item.productCode || item.productName).join(', ')
    throw httpError(409, `Associe os códigos de barras dos itens da NF-e aos produtos antes de importar: ${names}.`)
  }

  return createPurchase(
    organizationId,
    userId,
    {
      ...invoice,
      supplierId: supplierResult.rows[0].id,
      source: 'xml',
      items: invoice.items.map((item) => ({ ...item, productId: productByBarcode.get(item.barcode) })),
    },
    'xml',
    xml,
  )
}

export async function getPurchaseDetail(organizationId, purchaseId) {
  if (!isUuid(purchaseId)) throw httpError(400, 'Identificador da compra inválido.')
  const purchaseResult = await pool.query(
    `SELECT p.*, s.name AS supplier_name, s.cnpj AS supplier_cnpj,
            s.email AS supplier_email, s.phone AS supplier_phone,
            s.street AS supplier_street, s.address_number AS supplier_number,
            s.city AS supplier_city, s.state AS supplier_state
     FROM purchases p
     JOIN suppliers s ON s.organization_id = p.organization_id AND s.id = p.supplier_id
     WHERE p.organization_id = $1 AND p.id = $2`,
    [organizationId, purchaseId.toLowerCase()],
  )
  if (purchaseResult.rowCount === 0) throw httpError(404, 'A compra não foi encontrada.')
  const itemResult = await pool.query(
    `SELECT product_name, product_code, barcode, quantity, unit_cost_cents,
            line_total_cents, tax_cents
     FROM purchase_items
     WHERE organization_id = $1 AND purchase_id = $2
     ORDER BY created_at, product_name`,
    [organizationId, purchaseId.toLowerCase()],
  )
  const row = purchaseResult.rows[0]
  return {
    id: row.id,
    invoiceNumber: row.invoice_number,
    series: row.series,
    accessKey: row.access_key,
    issuedAt: new Date(row.issued_at).toISOString().slice(0, 10),
    source: row.source,
    supplier: {
      name: row.supplier_name,
      cnpj: row.supplier_cnpj,
      email: row.supplier_email,
      phone: row.supplier_phone,
      address: [row.supplier_street, row.supplier_number, row.supplier_city, row.supplier_state].filter(Boolean).join(', '),
    },
    items: itemResult.rows.map((item) => ({
      productName: item.product_name,
      productCode: item.product_code,
      barcode: item.barcode,
      quantity: safeInteger(item.quantity, 'a quantidade da compra'),
      unitCostCents: safeInteger(item.unit_cost_cents, 'o custo do item'),
      lineTotalCents: safeInteger(item.line_total_cents, 'o total do item'),
      taxCents: safeInteger(item.tax_cents, 'os impostos do item'),
    })),
    subtotalCents: safeInteger(row.subtotal_cents, 'o subtotal da compra'),
    discountCents: safeInteger(row.discount_cents, 'o desconto da compra'),
    taxCents: safeInteger(row.tax_cents, 'os impostos da compra'),
    otherChargesCents: safeInteger(row.other_charges_cents, 'os encargos da compra'),
    totalCents: safeInteger(row.total_cents, 'o total da compra'),
  }
}

export async function getPurchaseXml(organizationId, purchaseId) {
  if (!isUuid(purchaseId)) throw httpError(400, 'Identificador da compra inválido.')
  const result = await pool.query(
    `SELECT xml_content, invoice_number, series
     FROM purchases
     WHERE organization_id = $1 AND id = $2`,
    [organizationId, purchaseId.toLowerCase()],
  )
  if (result.rowCount === 0) throw httpError(404, 'A compra não foi encontrada.')
  if (!result.rows[0].xml_content) throw httpError(409, 'Esta compra não possui XML original importado.')
  return {
    xml: result.rows[0].xml_content,
    filename: `NFe_${result.rows[0].invoice_number}_${result.rows[0].series}.xml`,
  }
}

export async function getStockData(organizationId) {
  const [productsResult, movementsResult] = await Promise.all([
    pool.query(
      `SELECT ${PRODUCT_COLUMNS}
       FROM products
       WHERE organization_id = $1 AND active = TRUE
       ORDER BY name`,
      [organizationId],
    ),
    pool.query(
      `SELECT m.id, m.product_id, p.name AS product_name, m.movement_type,
              m.quantity_delta, m.note, m.created_at, u.name AS user_name
       FROM stock_movements m
       JOIN products p
         ON p.organization_id = m.organization_id AND p.id = m.product_id
       JOIN users u
         ON u.organization_id = m.organization_id AND u.id = m.user_id
       WHERE m.organization_id = $1
       ORDER BY m.created_at DESC
       LIMIT 100`,
      [organizationId],
    ),
  ])

  return {
    products: productsResult.rows.map(mapProduct),
    movements: movementsResult.rows.map((movement) => ({
      id: movement.id,
      productId: movement.product_id,
      productName: movement.product_name,
      movementType: movement.movement_type,
      quantityDelta: safeInteger(movement.quantity_delta, 'a movimentação de estoque'),
      note: movement.note,
      userName: movement.user_name,
      createdAt: new Date(movement.created_at).toISOString(),
    })),
  }
}

export async function adjustStock(organizationId, userId, input) {
  const adjustment = parseStockAdjustmentInput(input)
  return inTransaction(async (client) => {
    const currentResult = await client.query(
      `SELECT id, name, stock
       FROM products
       WHERE organization_id = $1 AND id = $2 AND active = TRUE
       FOR UPDATE`,
      [organizationId, adjustment.productId],
    )
    if (currentResult.rowCount === 0) {
      throw httpError(404, 'O produto selecionado não foi encontrado.')
    }

    const currentStock = safeInteger(currentResult.rows[0].stock, 'o estoque')
    const nextStock = currentStock + adjustment.quantityDelta
    if (nextStock < 0) {
      throw httpError(409, `A saída excede o estoque disponível de ${currentResult.rows[0].name}.`)
    }
    if (nextStock > 2_147_483_647) {
      throw httpError(400, 'O ajuste excede o limite máximo de estoque.')
    }

    const productResult = await client.query(
      `UPDATE products
       SET stock = $3, version = version + 1, updated_at = NOW()
       WHERE organization_id = $1 AND id = $2
       RETURNING ${PRODUCT_COLUMNS}`,
      [organizationId, adjustment.productId, nextStock],
    )
    await client.query(
      `INSERT INTO stock_movements
         (id, organization_id, product_id, user_id, movement_type, quantity_delta, note)
       VALUES ($1, $2, $3, $4, 'adjustment', $5, $6)`,
      [
        randomUUID(), organizationId, adjustment.productId, userId,
        adjustment.quantityDelta, adjustment.note,
      ],
    )

    return mapProduct(productResult.rows[0])
  })
}

export async function updateStockAdjustment(organizationId, userId, movementId, input) {
  if (!isUuid(movementId)) throw httpError(400, 'Identificador do ajuste inválido.')
  const adjustment = parseStockAdjustmentInput(input)

  return inTransaction(async (client) => {
    const movementResult = await client.query(
      `SELECT id, product_id, quantity_delta
       FROM stock_movements
       WHERE organization_id = $1 AND id = $2 AND movement_type = 'adjustment'
       FOR UPDATE`,
      [organizationId, movementId.toLowerCase()],
    )
    if (movementResult.rowCount === 0) {
      throw httpError(404, 'Este ajuste manual não foi encontrado ou não pode ser alterado.')
    }

    const movement = movementResult.rows[0]
    if (movement.product_id !== adjustment.productId) {
      throw httpError(400, 'O produto do ajuste não pode ser alterado. Exclua o ajuste e registre outro.')
    }

    const productResult = await client.query(
      `SELECT id, name, stock
       FROM products
       WHERE organization_id = $1 AND id = $2 AND active = TRUE
       FOR UPDATE`,
      [organizationId, movement.product_id],
    )
    if (productResult.rowCount === 0) throw httpError(404, 'O produto do ajuste não foi encontrado.')

    const currentStock = safeInteger(productResult.rows[0].stock, 'o estoque')
    const oldDelta = safeInteger(movement.quantity_delta, 'a movimentação de estoque')
    const nextStock = currentStock - oldDelta + adjustment.quantityDelta
    if (nextStock < 0) {
      throw httpError(409, `A alteração deixaria o estoque negativo para ${productResult.rows[0].name}.`)
    }
    if (nextStock > 2_147_483_647) {
      throw httpError(400, 'O ajuste excede o limite máximo de estoque.')
    }

    await client.query(
      `UPDATE products
       SET stock = $3, version = version + 1, updated_at = NOW()
       WHERE organization_id = $1 AND id = $2`,
      [organizationId, movement.product_id, nextStock],
    )
    await client.query(
      `UPDATE stock_movements
       SET quantity_delta = $3, note = $4
       WHERE organization_id = $1 AND id = $2`,
      [organizationId, movementId.toLowerCase(), adjustment.quantityDelta, adjustment.note],
    )

    const updatedProduct = await client.query(
      `SELECT ${PRODUCT_COLUMNS}
       FROM products
       WHERE organization_id = $1 AND id = $2`,
      [organizationId, movement.product_id],
    )
    return mapProduct(updatedProduct.rows[0])
  })
}

export async function removeStockAdjustment(organizationId, movementId) {
  if (!isUuid(movementId)) throw httpError(400, 'Identificador do ajuste inválido.')

  return inTransaction(async (client) => {
    const movementResult = await client.query(
      `SELECT id, product_id, quantity_delta
       FROM stock_movements
       WHERE organization_id = $1 AND id = $2 AND movement_type = 'adjustment'
       FOR UPDATE`,
      [organizationId, movementId.toLowerCase()],
    )
    if (movementResult.rowCount === 0) {
      throw httpError(404, 'Este ajuste manual não foi encontrado ou não pode ser excluído.')
    }

    const movement = movementResult.rows[0]
    const productResult = await client.query(
      `SELECT id, name, stock
       FROM products
       WHERE organization_id = $1 AND id = $2 AND active = TRUE
       FOR UPDATE`,
      [organizationId, movement.product_id],
    )
    if (productResult.rowCount === 0) throw httpError(404, 'O produto do ajuste não foi encontrado.')

    const currentStock = safeInteger(productResult.rows[0].stock, 'o estoque')
    const oldDelta = safeInteger(movement.quantity_delta, 'a movimentação de estoque')
    const nextStock = currentStock - oldDelta
    if (nextStock < 0) {
      throw httpError(409, `A exclusão deixaria o estoque negativo para ${productResult.rows[0].name}.`)
    }

    await client.query(
      `UPDATE products
       SET stock = $3, version = version + 1, updated_at = NOW()
       WHERE organization_id = $1 AND id = $2`,
      [organizationId, movement.product_id, nextStock],
    )
    await client.query(
      `DELETE FROM stock_movements
       WHERE organization_id = $1 AND id = $2`,
      [organizationId, movementId.toLowerCase()],
    )

    const updatedProduct = await client.query(
      `SELECT ${PRODUCT_COLUMNS}
       FROM products
       WHERE organization_id = $1 AND id = $2`,
      [organizationId, movement.product_id],
    )
    return mapProduct(updatedProduct.rows[0])
  })
}

export async function saveProduct(organizationId, userId, input, productId = null) {
  const product = parseProductInput(input)
  try {
    return await inTransaction(async (client) => {
      if (productId === null) {
        const id = randomUUID()
        const result = await client.query(
          `INSERT INTO products
             (id, organization_id, name, barcode, ncm, category, cost_cents,
              price_cents, stock, min_stock)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           RETURNING ${PRODUCT_COLUMNS}`,
          [
            id,
            organizationId,
            product.name,
            product.barcode,
            product.ncm,
            product.category,
            product.costCents,
            product.priceCents,
            product.stock,
            product.minStock,
          ],
        )
        if (product.stock > 0) {
          await client.query(
            `INSERT INTO stock_movements
               (id, organization_id, product_id, user_id, movement_type, quantity_delta, note)
             VALUES ($1, $2, $3, $4, 'opening', $5, 'Estoque inicial')`,
            [randomUUID(), organizationId, id, userId, product.stock],
          )
        }
        return mapProduct(result.rows[0])
      }

      if (product.expectedVersion === null) {
        throw httpError(400, 'Atualize o produto pela versão mais recente da lista.')
      }

      const currentResult = await client.query(
        `SELECT ${PRODUCT_COLUMNS}
         FROM products
         WHERE organization_id = $1 AND id = $2 AND active = TRUE
         FOR UPDATE`,
        [organizationId, productId],
      )
      if (currentResult.rowCount === 0) {
        throw httpError(404, 'O produto selecionado não foi encontrado.')
      }

      const current = currentResult.rows[0]
      if (Number(current.version) !== product.expectedVersion) {
        throw httpError(409, 'Este produto foi alterado por outro usuário. Atualize a lista e tente novamente.')
      }
      const stockDelta = product.stock - Number(current.stock)
      const result = await client.query(
        `UPDATE products
         SET name = $3, barcode = $4, ncm = $5, category = $6, cost_cents = $7,
             price_cents = $8, stock = $9, min_stock = $10,
             version = version + 1, updated_at = NOW()
         WHERE organization_id = $1 AND id = $2 AND version = $11
         RETURNING ${PRODUCT_COLUMNS}`,
        [
          organizationId,
          productId,
          product.name,
          product.barcode,
          product.ncm,
          product.category,
          product.costCents,
          product.priceCents,
          product.stock,
          product.minStock,
          product.expectedVersion,
        ],
      )
      if (stockDelta !== 0) {
        await client.query(
          `INSERT INTO stock_movements
             (id, organization_id, product_id, user_id, movement_type, quantity_delta, note)
           VALUES ($1, $2, $3, $4, 'adjustment', $5, 'Ajuste pelo cadastro de produto')`,
          [randomUUID(), organizationId, productId, userId, stockDelta],
        )
      }
      return mapProduct(result.rows[0])
    })
  } catch (error) {
    mapBarcodeConflict(error)
  }
}

export async function archiveProduct(organizationId, productId) {
  const result = await pool.query(
    `UPDATE products
     SET active = FALSE, updated_at = NOW()
     WHERE organization_id = $1 AND id = $2 AND active = TRUE
     RETURNING id`,
    [organizationId, productId],
  )
  if (result.rowCount === 0) throw httpError(404, 'O produto selecionado não foi encontrado.')
}

export async function finalizeSale(organizationId, userId, input) {
  const saleInput = parseSaleInput(input)
  return inTransaction(async (client) => {
    const productIds = saleInput.items.map((item) => item.productId)
    const productResult = await client.query(
      `SELECT id, name, barcode, ncm, cost_cents, price_cents, stock
       FROM products
       WHERE organization_id = $1 AND active = TRUE AND id = ANY($2::uuid[])
       ORDER BY id
       FOR UPDATE`,
      [organizationId, productIds],
    )
    if (productResult.rowCount !== productIds.length) {
      throw httpError(409, 'Um dos produtos da venda não está mais disponível.')
    }

    const products = new Map(productResult.rows.map((product) => [product.id, product]))
    const items = saleInput.items.map(({ productId, quantity }) => {
      const product = products.get(productId)
      if (Number(product.stock) < quantity) {
        throw httpError(409, `Estoque insuficiente para ${product.name}.`)
      }
      const unitPriceCents = safeInteger(product.price_cents, 'o preço')
      const unitCostCents = safeInteger(product.cost_cents, 'o custo')
      const lineTotalCents = unitPriceCents * quantity
      if (!Number.isSafeInteger(lineTotalCents)) {
        throw httpError(400, `O total de ${product.name} excede o limite permitido.`)
      }
      return {
        productId,
        name: product.name,
        barcode: product.barcode || '',
        ncm: String(product.ncm || '').replace(/\D/g, ''),
        quantity,
        unitPriceCents,
        unitCostCents,
        lineTotalCents,
      }
    })

    const subtotalCents = items.reduce((sum, item) => sum + item.lineTotalCents, 0)
    if (!Number.isSafeInteger(subtotalCents) || subtotalCents <= 0) {
      throw httpError(400, 'O subtotal da venda precisa ser maior que zero.')
    }
    if (saleInput.discountCents >= subtotalCents) {
      throw httpError(400, 'O desconto deve ser menor que o subtotal.')
    }

    const totalCents = subtotalCents - saleInput.discountCents

    const ncms = [...new Set(items.map((item) => item.ncm).filter((ncm) => /^\d{8}$/.test(ncm)))]
    let ibptByNcm = new Map()
    if (ncms.length > 0) {
      const soldDate = new Date().toISOString().slice(0, 10)
      const ibptResult = await client.query(
        `SELECT DISTINCT ON (ncm) ncm,
                aliquota_federal_bps, aliquota_estadual_bps, aliquota_municipal_bps
         FROM ibpt_rates
         WHERE ncm = ANY($1::varchar[]) AND vigencia_inicio <= $2::date AND vigencia_fim >= $2::date
         ORDER BY ncm, vigencia_inicio DESC, vigencia_fim DESC, updated_at DESC`,
        [ncms, soldDate],
      )
      ibptByNcm = new Map(ibptResult.rows.map((row) => [row.ncm, {
        federalBps: Number(row.aliquota_federal_bps),
        stateBps: Number(row.aliquota_estadual_bps),
        municipalBps: Number(row.aliquota_municipal_bps),
      }]))
    }

    let approximateTaxCents = 0
    for (const item of items) {
      const ibpt = ibptByNcm.get(item.ncm)
      const rateBps = ibpt
        ? ibpt.federalBps + ibpt.stateBps + ibpt.municipalBps
        : 0
      const discountForItem = subtotalCents > 0
        ? Math.floor(saleInput.discountCents * item.lineTotalCents / subtotalCents)
        : 0
      const taxableCents = item.lineTotalCents - discountForItem
      const itemTaxCents = rateBps > 0
        ? Math.round(taxableCents * rateBps / 10000)
        : 0
      item.approximateTaxCents = itemTaxCents
      item.approximateTaxRateBps = rateBps
      approximateTaxCents += itemTaxCents
    }
    const amountReceivedCents = saleInput.paymentMethod === 'cash'
      ? saleInput.amountReceivedCents
      : totalCents
    if (amountReceivedCents < totalCents) {
      throw httpError(400, 'O valor recebido precisa cobrir o total da venda.')
    }
    const changeCents = saleInput.paymentMethod === 'cash'
      ? amountReceivedCents - totalCents
      : 0
    const costTotalCents = items.reduce(
      (sum, item) => sum + item.unitCostCents * item.quantity,
      0,
    )
    const profitCents = totalCents - costTotalCents
    if (!Number.isSafeInteger(costTotalCents) || !Number.isSafeInteger(profitCents)) {
      throw httpError(400, 'Os valores totais da venda excedem o limite permitido.')
    }

    const id = randomUUID()
    const saleResult = await client.query(
      `INSERT INTO sales
         (id, organization_id, user_id, seller_id, subtotal_cents, discount_cents,
          total_cents, payment_method, amount_received_cents, change_cents, profit_cents,
          approximate_tax_cents, approximate_tax_rate_bps)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING sold_at`,
      [
        id,
        organizationId,
        userId,
        userId,
        subtotalCents,
        saleInput.discountCents,
        totalCents,
        saleInput.paymentMethod,
        amountReceivedCents,
        changeCents,
        profitCents,
        approximateTaxCents,
        approximateTaxCents > 0 && totalCents > 0
          ? Math.round(approximateTaxCents * 10000 / totalCents)
          : 0,
      ],
    )
    await client.query(
      `INSERT INTO financial_entries
         (id, organization_id, sale_id, entry_type, amount_cents, payment_method, description)
       VALUES ($1, $2, $3, 'income', $4, $5, 'Receita de venda')`,
      [randomUUID(), organizationId, id, totalCents, saleInput.paymentMethod],
    )

    for (const item of items) {
      await client.query(
        `INSERT INTO sale_items
           (id, organization_id, sale_id, product_id, product_name, product_barcode,
            quantity, unit_price_cents, unit_cost_cents, line_total_cents,
            ncm, approximate_tax_cents, approximate_tax_rate_bps)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
        [
          randomUUID(),
          organizationId,
          id,
          item.productId,
          item.name,
          item.barcode || null,
          item.quantity,
          item.unitPriceCents,
          item.unitCostCents,
          item.lineTotalCents,
          item.ncm || null,
          item.approximateTaxCents,
          item.approximateTaxRateBps,
        ],
      )
      await client.query(
        `UPDATE products
         SET stock = stock - $3, version = version + 1, updated_at = NOW()
         WHERE organization_id = $1 AND id = $2`,
        [organizationId, item.productId, item.quantity],
      )
      await client.query(
        `INSERT INTO stock_movements
           (id, organization_id, product_id, user_id, sale_id,
            movement_type, quantity_delta, note)
         VALUES ($1, $2, $3, $4, $5, 'sale', $6, 'Venda concluída')`,
        [
          randomUUID(),
          organizationId,
          item.productId,
          userId,
          id,
          -item.quantity,
        ],
      )
    }

    return {
      id,
      soldAt: new Date(saleResult.rows[0].sold_at).toISOString(),
      items,
      subtotalCents,
      discountCents: saleInput.discountCents,
      totalCents,
      paymentMethod: saleInput.paymentMethod,
      amountReceivedCents,
      changeCents,
      profitCents,
      approximateTaxCents,
      approximateTaxRateBps: approximateTaxCents > 0 && totalCents > 0
        ? Math.round(approximateTaxCents * 10000 / totalCents)
        : 0,
    }
  })
}

export async function listSales(organizationId) {
  const result = await pool.query(
    `SELECT s.id, s.sold_at, s.total_cents, s.payment_method, s.status, s.cancelled_at,
            seller.name AS seller_name,
            s.approximate_tax_cents, s.approximate_tax_rate_bps,
            COUNT(i.id)::int AS item_count
     FROM sales s
     LEFT JOIN users seller
       ON seller.organization_id = s.organization_id AND seller.id = s.seller_id
     LEFT JOIN sale_items i
       ON i.organization_id = s.organization_id AND i.sale_id = s.id
     WHERE s.organization_id = $1
     GROUP BY s.id, seller.name
     ORDER BY s.sold_at DESC
     LIMIT 100`,
    [organizationId],
  )
  return result.rows.map((sale) => ({
    id: sale.id,
    soldAt: new Date(sale.sold_at).toISOString(),
    totalCents: safeInteger(sale.total_cents, 'o valor da venda'),
    paymentMethod: sale.payment_method,
    sellerName: sale.seller_name || 'Não informado',
    approximateTaxCents: safeInteger(sale.approximate_tax_cents, 'os tributos aproximados'),
    approximateTaxRateBps: safeInteger(sale.approximate_tax_rate_bps, 'a taxa aproximada'),
    status: sale.status,
    cancelledAt: sale.cancelled_at ? new Date(sale.cancelled_at).toISOString() : null,
    itemCount: safeInteger(sale.item_count, 'a quantidade de itens vendidos'),
  }))
}

export async function cancelSale(organizationId, userId, saleId) {
  return inTransaction(async (client) => {
    const saleResult = await client.query(
      `SELECT id, status, total_cents, payment_method
       FROM sales
       WHERE organization_id = $1 AND id = $2
       FOR UPDATE`,
      [organizationId, saleId],
    )
    if (saleResult.rowCount === 0) {
      throw httpError(404, 'A venda selecionada não foi encontrada.')
    }
    const sale = saleResult.rows[0]
    if (sale.status !== 'completed') {
      throw httpError(409, 'Esta venda já foi cancelada.')
    }

    const incomeResult = await client.query(
      `SELECT id
       FROM financial_entries
       WHERE organization_id = $1 AND sale_id = $2 AND entry_type = 'income'
       FOR UPDATE`,
      [organizationId, saleId],
    )
    if (incomeResult.rowCount !== 1) {
      throw new Error('Lançamento financeiro da venda não encontrado.')
    }

    const itemsResult = await client.query(
      `SELECT product_id, quantity
       FROM sale_items
       WHERE organization_id = $1 AND sale_id = $2
       ORDER BY product_id`,
      [organizationId, saleId],
    )
    for (const item of itemsResult.rows) {
      await client.query(
        `UPDATE products
         SET stock = stock + $3, version = version + 1, updated_at = NOW()
         WHERE organization_id = $1 AND id = $2`,
        [organizationId, item.product_id, item.quantity],
      )
      await client.query(
        `INSERT INTO stock_movements
           (id, organization_id, product_id, user_id, sale_id,
            movement_type, quantity_delta, note)
         VALUES ($1, $2, $3, $4, $5, 'sale_cancel', $6, 'Estorno de venda')`,
        [randomUUID(), organizationId, item.product_id, userId, saleId, item.quantity],
      )
    }

    await client.query(
      `UPDATE sales
       SET status = 'cancelled', cancelled_at = NOW()
       WHERE organization_id = $1 AND id = $2`,
      [organizationId, saleId],
    )
    await client.query(
      `INSERT INTO financial_entries
         (id, organization_id, sale_id, reversal_of_id, entry_type,
          amount_cents, payment_method, description)
       VALUES ($1, $2, $3, $4, 'expense', $5, $6, 'Estorno de venda')`,
      [
        randomUUID(), organizationId, saleId, incomeResult.rows[0].id,
        sale.total_cents, sale.payment_method,
      ],
    )

    return { id: saleId, status: 'cancelled' }
  })
}

function dateKeyInTimeZone(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${values.year}-${values.month}-${values.day}`
}

function shiftDateKey(dateKey, days) {
  const [year, month, day] = dateKey.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

export async function getOrganizationSettings(organizationId) {
  const result = await pool.query(
    `SELECT name, trade_name, cnpj, state_registration, phone, email,
            postal_code, street, address_number, complement, district, city, state,
            timezone, receipt_title, receipt_footer, auto_print_receipt
     FROM organizations
     WHERE id = $1`,
    [organizationId],
  )
  if (result.rowCount === 0) throw httpError(404, 'A empresa não foi encontrada.')
  const row = result.rows[0]
  return {
    name: row.name,
    tradeName: row.trade_name,
    cnpj: row.cnpj,
    stateRegistration: row.state_registration,
    phone: row.phone,
    email: row.email,
    postalCode: row.postal_code,
    street: row.street,
    addressNumber: row.address_number,
    complement: row.complement,
    district: row.district,
    city: row.city,
    state: row.state,
    timezone: row.timezone,
    receiptTitle: row.receipt_title,
    receiptFooter: row.receipt_footer,
    autoPrintReceipt: row.auto_print_receipt,
  }
}

export async function saveOrganizationSettings(organizationId, input) {
  const settings = parseOrganizationSettingsInput(input)
  const result = await pool.query(
    `UPDATE organizations
     SET name=$2, trade_name=$3, cnpj=$4, state_registration=$5, phone=$6, email=$7,
         postal_code=$8, street=$9, address_number=$10, complement=$11, district=$12,
         city=$13, state=$14, timezone=$15, receipt_title=$16, receipt_footer=$17,
         auto_print_receipt=$18
     WHERE id=$1
     RETURNING id`,
    [organizationId, settings.name, settings.tradeName, settings.cnpj, settings.stateRegistration,
      settings.phone, settings.email, settings.postalCode, settings.street, settings.addressNumber,
      settings.complement, settings.district, settings.city, settings.state, settings.timezone,
      settings.receiptTitle, settings.receiptFooter, settings.autoPrintReceipt],
  )
  if (result.rowCount === 0) throw httpError(404, 'A empresa não foi encontrada.')
  return getOrganizationSettings(organizationId)
}

export async function listOrganizationUsers(organizationId) {
  const result = await pool.query(
    `SELECT id, name, email, role, status, created_at
     FROM users
     WHERE organization_id = $1
     ORDER BY role DESC, name`,
    [organizationId],
  )
  return result.rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    status: row.status,
    createdAt: new Date(row.created_at).toISOString(),
  }))
}

export async function saveOrganizationUser(organizationId, actingUserId, input, userId = null) {
  const isEditing = userId !== null
  const parsed = parseOrganizationUserInput(input, { editing: isEditing })
  const bcryptModule = await import('bcryptjs')
  const bcrypt = bcryptModule.default || bcryptModule

  try {
    if (!isEditing) {
      const passwordHash = await bcrypt.hash(parsed.password, 12)
      const result = await pool.query(
        `INSERT INTO users (id, organization_id, name, email, password_hash, role, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, name, email, role, status, created_at`,
        [randomUUID(), organizationId, parsed.name, parsed.email, passwordHash, parsed.role, parsed.status],
      )
      const row = result.rows[0]
      return { id: row.id, name: row.name, email: row.email, role: row.role, status: row.status, createdAt: new Date(row.created_at).toISOString() }
    }

    if (userId === actingUserId && parsed.status === 'disabled') {
      throw httpError(409, 'Você não pode desativar sua própria conta.')
    }

    const passwordHash = parsed.password ? await bcrypt.hash(parsed.password, 12) : null
    const result = await pool.query(
      `UPDATE users
       SET name = $3, email = $4, role = $5, status = $6,
           password_hash = CASE WHEN $7::text IS NULL THEN password_hash ELSE $7 END
       WHERE organization_id = $1 AND id = $2
       RETURNING id, name, email, role, status, created_at`,
      [organizationId, userId, parsed.name, parsed.email, parsed.role, parsed.status, passwordHash],
    )
    if (result.rowCount === 0) throw httpError(404, 'O usuário não foi encontrado.')
    const row = result.rows[0]
    return { id: row.id, name: row.name, email: row.email, role: row.role, status: row.status, createdAt: new Date(row.created_at).toISOString() }
  } catch (error) {
    if (error.code === '23505') throw httpError(409, 'Já existe uma conta com este e-mail.')
    throw error
  }
}

export async function getReportsData(organizationId, input = {}) {
  const endDate = /^\d{4}-\d{2}-\d{2}$/.test(input.endDate || '')
    ? input.endDate
    : new Date().toISOString().slice(0, 10)
  const startDate = /^\d{4}-\d{2}-\d{2}$/.test(input.startDate || '')
    ? input.startDate
    : shiftDateKey(endDate, -29)
  if (startDate > endDate) throw httpError(400, 'O período inicial não pode ser posterior ao período final.')

  const boundaries = await pool.query(
    `SELECT $1::date::timestamp AS start_at, ($2::date + 1)::timestamp AS end_at`,
    [startDate, endDate],
  )
  const { start_at: startAt, end_at: endAt } = boundaries.rows[0]

  const [summaryResult, salesResult, productsResult, financeResult] = await Promise.all([
    pool.query(
      `SELECT COUNT(*)::int AS sales_count,
              COALESCE(SUM(subtotal_cents), 0)::bigint AS subtotal_cents,
              COALESCE(SUM(discount_cents), 0)::bigint AS discount_cents,
              COALESCE(SUM(total_cents), 0)::bigint AS revenue_cents,
              COALESCE(SUM(profit_cents), 0)::bigint AS profit_cents,
              COALESCE(SUM(approximate_tax_cents), 0)::bigint AS tax_cents
       FROM sales
       WHERE organization_id = $1 AND status = 'completed' AND sold_at >= $2 AND sold_at < $3`,
      [organizationId, startAt, endAt],
    ),
    pool.query(
      `SELECT i.product_id, i.product_name,
              COALESCE(i.ncm, '') AS ncm,
              SUM(i.quantity)::int AS quantity,
              SUM(i.line_total_cents)::bigint AS revenue_cents,
              SUM(i.approximate_tax_cents)::bigint AS tax_cents
       FROM sale_items i
       JOIN sales s ON s.organization_id = i.organization_id AND s.id = i.sale_id
       WHERE i.organization_id = $1 AND s.status = 'completed' AND s.sold_at >= $2 AND s.sold_at < $3
       GROUP BY i.product_id, i.product_name, i.ncm
       ORDER BY revenue_cents DESC, i.product_name
       LIMIT 100`,
      [organizationId, startAt, endAt],
    ),
    pool.query(
      `SELECT id, name, ncm, stock, min_stock, cost_cents, price_cents
       FROM products
       WHERE organization_id = $1 AND active = TRUE
       ORDER BY (stock <= min_stock) DESC, stock ASC, name
       LIMIT 200`,
      [organizationId],
    ),
    pool.query(
      `SELECT
         COALESCE(SUM(amount_cents) FILTER (WHERE entry_type='income'), 0)::bigint AS income_cents,
         COALESCE(SUM(amount_cents) FILTER (WHERE entry_type='expense'), 0)::bigint AS expense_cents,
         COALESCE(SUM(amount_cents) FILTER (WHERE entry_type='expense' AND payment_status='pending'), 0)::bigint AS payable_pending_cents,
         COALESCE(SUM(amount_cents) FILTER (WHERE entry_type='expense' AND due_date < CURRENT_DATE AND payment_status='pending'), 0)::bigint AS overdue_cents
       FROM financial_entries
       WHERE organization_id = $1 AND created_at >= $2 AND created_at < $3`,
      [organizationId, startAt, endAt],
    ),
  ])

  const summary = summaryResult.rows[0]
  return {
    period: { startDate, endDate },
    summary: {
      salesCount: safeInteger(summary.sales_count, 'a quantidade de vendas'),
      subtotalCents: safeInteger(summary.subtotal_cents, 'o subtotal das vendas'),
      discountCents: safeInteger(summary.discount_cents, 'os descontos'),
      revenueCents: safeInteger(summary.revenue_cents, 'o faturamento'),
      profitCents: safeInteger(summary.profit_cents, 'o lucro'),
      taxCents: safeInteger(summary.tax_cents, 'os tributos aproximados'),
    },
    products: salesResult.rows.map((row) => ({
      productId: row.product_id,
      name: row.product_name,
      ncm: row.ncm,
      quantity: Number(row.quantity),
      revenueCents: safeInteger(row.revenue_cents, 'a receita por produto'),
      taxCents: safeInteger(row.tax_cents, 'os tributos por produto'),
    })),
    stock: productsResult.rows.map((row) => ({
      id: row.id,
      name: row.name,
      ncm: row.ncm,
      stock: safeInteger(row.stock, 'o estoque'),
      minStock: safeInteger(row.min_stock, 'o estoque mínimo'),
      costCents: safeInteger(row.cost_cents, 'o custo'),
      priceCents: safeInteger(row.price_cents, 'o preço'),
      low: Number(row.stock) <= Number(row.min_stock),
    })),
    finance: {
      incomeCents: safeInteger(financeResult.rows[0].income_cents, 'as receitas financeiras'),
      expenseCents: safeInteger(financeResult.rows[0].expense_cents, 'as despesas financeiras'),
      payablePendingCents: safeInteger(financeResult.rows[0].payable_pending_cents, 'as contas a pagar'),
      overdueCents: safeInteger(financeResult.rows[0].overdue_cents, 'os vencimentos'),
    },
  }
}

export async function getDashboardData(organizationId) {
  const organizationResult = await pool.query(
    'SELECT timezone FROM organizations WHERE id = $1',
    [organizationId],
  )
  if (organizationResult.rowCount === 0) {
    throw httpError(404, 'A empresa desta sessão não foi encontrada.')
  }

  const timeZone = organizationResult.rows[0].timezone
  const todayKey = dateKeyInTimeZone(new Date(), timeZone)
  const weekStartKey = shiftDateKey(todayKey, -6)
  const monthStartKey = `${todayKey.slice(0, 7)}-01`
  const [year, month] = todayKey.slice(0, 7).split('-').map(Number)
  const nextMonthKey = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10)
  const tomorrowKey = shiftDateKey(todayKey, 1)

  const boundariesResult = await pool.query(
    `SELECT
       $1::date::timestamp AT TIME ZONE $2 AS today_start,
       $3::date::timestamp AT TIME ZONE $2 AS tomorrow_start,
       $4::date::timestamp AT TIME ZONE $2 AS month_start,
       $5::date::timestamp AT TIME ZONE $2 AS next_month_start,
       $6::date::timestamp AT TIME ZONE $2 AS week_start`,
    [todayKey, timeZone, tomorrowKey, monthStartKey, nextMonthKey, weekStartKey],
  )
  const boundaries = boundariesResult.rows[0]
  const [productsResult, todayResult, monthResult, dailyResult, recentResult, bestSellersResult] =
    await Promise.all([
      pool.query(
        `SELECT COUNT(*)::int AS product_count,
                COUNT(*) FILTER (WHERE stock <= min_stock)::int AS low_stock_count
         FROM products
         WHERE organization_id = $1 AND active = TRUE`,
        [organizationId],
      ),
      pool.query(
        `SELECT COUNT(*)::int AS sales_count,
                COALESCE(SUM(total_cents), 0) AS total_cents
         FROM sales
         WHERE organization_id = $1 AND status = 'completed' AND sold_at >= $2 AND sold_at < $3`,
        [organizationId, boundaries.today_start, boundaries.tomorrow_start],
      ),
      pool.query(
        `SELECT COALESCE(SUM(total_cents), 0) AS total_cents,
                COALESCE(SUM(profit_cents), 0) AS profit_cents
         FROM sales
         WHERE organization_id = $1 AND status = 'completed' AND sold_at >= $2 AND sold_at < $3`,
        [organizationId, boundaries.month_start, boundaries.next_month_start],
      ),
      pool.query(
        `SELECT TO_CHAR(sold_at AT TIME ZONE $2, 'YYYY-MM-DD') AS date_key,
                SUM(total_cents) AS total_cents
         FROM sales
         WHERE organization_id = $1 AND status = 'completed' AND sold_at >= $3 AND sold_at < $4
         GROUP BY date_key`,
        [organizationId, timeZone, boundaries.week_start, boundaries.tomorrow_start],
      ),
      pool.query(
        `SELECT s.id, s.sold_at, s.total_cents, s.payment_method,
                COALESCE(SUM(i.quantity), 0) AS item_count
         FROM sales s
         LEFT JOIN sale_items i
           ON i.organization_id = s.organization_id AND i.sale_id = s.id
         WHERE s.organization_id = $1 AND s.status = 'completed'
         GROUP BY s.id
         ORDER BY s.sold_at DESC
         LIMIT 4`,
        [organizationId],
      ),
      pool.query(
        `SELECT i.product_id, i.product_name AS name,
                SUM(i.quantity) AS quantity,
                SUM(i.line_total_cents) AS revenue_cents,
                p.category, p.stock, p.min_stock
         FROM sale_items i
         JOIN sales s
           ON s.organization_id = i.organization_id AND s.id = i.sale_id
         JOIN products p
           ON p.organization_id = i.organization_id AND p.id = i.product_id
         WHERE s.organization_id = $1 AND s.status = 'completed'
         GROUP BY i.product_id, i.product_name, p.category, p.stock, p.min_stock
         ORDER BY SUM(i.quantity) DESC, i.product_name
         LIMIT 3`,
        [organizationId],
      ),
    ])

  const dailyTotals = new Map(
    dailyResult.rows.map((row) => [row.date_key, safeInteger(row.total_cents, 'o faturamento diário')]),
  )
  const lastSevenDays = Array.from({ length: 7 }, (_, index) => {
    const key = shiftDateKey(weekStartKey, index)
    const date = new Date(`${key}T00:00:00Z`)
    return {
      key,
      label: new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' })
        .format(date)
        .replace('.', ''),
      totalCents: dailyTotals.get(key) || 0,
    }
  })
  const products = productsResult.rows[0]
  const today = todayResult.rows[0]
  const monthTotals = monthResult.rows[0]

  return {
    productCount: Number(products.product_count),
    lowStockCount: Number(products.low_stock_count),
    todaySalesCount: Number(today.sales_count),
    todayTotalCents: safeInteger(today.total_cents, 'as vendas de hoje'),
    monthTotalCents: safeInteger(monthTotals.total_cents, 'o faturamento mensal'),
    estimatedProfitCents: safeInteger(monthTotals.profit_cents, 'o lucro mensal'),
    lastSevenDays,
    recentSales: recentResult.rows.map((sale) => ({
      id: sale.id,
      soldAt: new Date(sale.sold_at).toISOString(),
      totalCents: safeInteger(sale.total_cents, 'o valor da venda'),
      paymentMethod: sale.payment_method,
      itemCount: safeInteger(sale.item_count, 'a quantidade de itens vendidos'),
    })),
    bestSellers: bestSellersResult.rows.map((product) => ({
      productId: product.product_id,
      name: product.name,
      quantity: safeInteger(product.quantity, 'a quantidade de produtos vendidos'),
      revenueCents: safeInteger(product.revenue_cents, 'o faturamento por produto'),
      category: product.category,
      stock: safeInteger(product.stock, 'o estoque'),
      minStock: safeInteger(product.min_stock, 'o estoque mínimo'),
    })),
    hasSales: recentResult.rowCount > 0,
  }
}
