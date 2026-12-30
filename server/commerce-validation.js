import { isUuid } from './validation.js'

const MAX_STOCK = 2_147_483_647
const PAYMENT_METHODS = new Set(['cash', 'pix', 'credit', 'debit'])

function invalid(message) {
  const error = new Error(message)
  error.statusCode = 400
  throw error
}

function requiredText(value, label, maxLength) {
  if (typeof value !== 'string') invalid(`Informe ${label}.`)
  const text = value.trim()
  if (!text || text.length > maxLength) invalid(`Informe ${label} com até ${maxLength} caracteres.`)
  return text
}

function optionalText(value, label, maxLength) {
  if (value === undefined || value === null || value === '') return null
  if (typeof value !== 'string') invalid(`Informe ${label} válido.`)
  const text = value.trim()
  if (text.length > maxLength) invalid(`${label} deve ter até ${maxLength} caracteres.`)
  return text || null
}

function boundedText(value, label, maxLength) {
  if (typeof value !== 'string') invalid(`Informe ${label}.`)
  const text = value.trim()
  if (text.length > maxLength) invalid(`${label} deve ter até ${maxLength} caracteres.`)
  return text
}

function categoryText(value) {
  return boundedText(value, 'uma categoria válida', 80)
}

function nonNegativeInteger(value, label) {
  const number = Number(value)
  if (!Number.isSafeInteger(number) || number < 0) invalid(`Informe ${label} válido.`)
  return number
}

export function parseProductInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    invalid('Informe os dados do produto.')
  }

  const stock = nonNegativeInteger(body.stock, 'o estoque')
  const minStock = nonNegativeInteger(body.minStock, 'o estoque mínimo')
  const expectedVersion = body.expectedVersion == null
    ? null
    : nonNegativeInteger(body.expectedVersion, 'a versão do produto')
  if (stock > MAX_STOCK || minStock > MAX_STOCK) {
    invalid('O estoque informado excede o limite permitido.')
  }
  if (expectedVersion !== null && (expectedVersion < 1 || expectedVersion > MAX_STOCK)) {
    invalid('A versão do produto é inválida.')
  }

  const rawNcm = optionalText(body.ncm, 'o NCM', 8) ?? ''
  const ncm = rawNcm.replace(/\D/g, '')
  if (ncm && !/^\d{8}$/.test(ncm)) invalid('Informe um NCM válido com 8 dígitos.')

  return {
    name: requiredText(body.name, 'o nome do produto', 120),
    barcode: optionalText(body.barcode, 'o código de barras', 64),
    ncm,
    category: categoryText(body.category),
    costCents: nonNegativeInteger(body.costCents, 'o custo'),
    priceCents: nonNegativeInteger(body.priceCents, 'o preço'),
    stock,
    minStock,
    expectedVersion,
  }
}

export function parseStockAdjustmentInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    invalid('Informe os dados do ajuste de estoque.')
  }
  if (!isUuid(body.productId)) invalid('Selecione um produto válido para o ajuste.')

  const quantityDelta = Number(body.quantityDelta)
  if (!Number.isSafeInteger(quantityDelta) || quantityDelta === 0 || Math.abs(quantityDelta) > MAX_STOCK) {
    invalid('Informe uma quantidade inteira positiva para entrada ou saída.')
  }

  return {
    productId: body.productId.toLowerCase(),
    quantityDelta,
    note: requiredText(body.note, 'o motivo do ajuste', 200),
  }
}

function validCnpj(value) {
  if (!/^\d{14}$/.test(value) || /^([0-9])\1{13}$/.test(value)) return false
  const digits = [...value].map(Number)
  const firstWeights = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
  const secondWeights = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
  const digitFor = (values, weights) => {
    const remainder = values.reduce((sum, digit, index) => sum + digit * weights[index], 0) % 11
    return remainder < 2 ? 0 : 11 - remainder
  }
  const firstDigit = digitFor(digits.slice(0, 12), firstWeights)
  const secondDigit = digitFor([...digits.slice(0, 12), firstDigit], secondWeights)
  return digits[12] === firstDigit && digits[13] === secondDigit
}

function dateOnly(value, label) {
  const date = requiredText(value, label, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) invalid(`Informe ${label} no formato AAAA-MM-DD.`)
  const parsed = new Date(`${date}T00:00:00.000Z`)
  if (Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== date) {
    invalid(`Informe ${label} como uma data válida.`)
  }
  return date
}

export function parseSupplierInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    invalid('Informe os dados do fornecedor.')
  }
  const rawCnpj = requiredText(body.cnpj, 'o CNPJ do fornecedor', 24)
  const cnpj = rawCnpj.replace(/\D/g, '')
  if (!validCnpj(cnpj)) invalid('Informe um CNPJ válido para o fornecedor.')

  const email = optionalText(body.email, 'um e-mail válido', 160) ?? ''
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    invalid('Informe um e-mail válido para o fornecedor.')
  }
  const state = (optionalText(body.state, 'a UF', 2) ?? '').toUpperCase()
  if (state && !/^[A-Z]{2}$/.test(state)) invalid('Informe uma UF válida com duas letras.')

  return {
    name: requiredText(body.name, 'o nome do fornecedor', 120),
    cnpj,
    stateRegistration: optionalText(body.stateRegistration, 'a inscrição estadual', 32) ?? '',
    email,
    phone: optionalText(body.phone, 'um telefone válido', 32) ?? '',
    postalCode: (optionalText(body.postalCode, 'o CEP', 8) ?? '').replace(/\D/g, ''),
    street: optionalText(body.street, 'o logradouro', 120) ?? '',
    addressNumber: optionalText(body.addressNumber, 'o número', 20) ?? '',
    complement: optionalText(body.complement, 'o complemento', 80) ?? '',
    district: optionalText(body.district, 'o bairro', 80) ?? '',
    city: optionalText(body.city, 'a cidade', 80) ?? '',
    state,
  }
}

export function parseFinancialEntryInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) invalid('Informe os dados do lançamento financeiro.')
  if (!['income', 'expense'].includes(body.entryType)) invalid('Informe se o lançamento é receita ou despesa.')
  const amountCents = nonNegativeInteger(body.amountCents, 'o valor do lançamento')
  if (amountCents < 1) invalid('O valor do lançamento precisa ser maior que zero.')
  const paymentStatus = body.paymentStatus === 'pending' ? 'pending' : 'paid'
  const dueDate = body.dueDate ? dateOnly(body.dueDate, 'o vencimento') : null
  if (paymentStatus === 'pending' && !dueDate) invalid('Informe o vencimento do lançamento pendente.')
  const paymentMethod = body.paymentMethod ?? null
  if (paymentMethod !== null && !PAYMENT_METHODS.has(paymentMethod)) invalid('Informe uma forma de pagamento válida.')
  const categoryId = body.categoryId == null || body.categoryId === ''
    ? null
    : body.categoryId.toLowerCase()
  if (categoryId && !isUuid(categoryId)) invalid('Selecione uma categoria financeira válida.')
  return {
    entryType: body.entryType,
    amountCents,
    paymentMethod,
    description: requiredText(body.description, 'a descrição', 200),
    paymentStatus,
    dueDate,
    categoryId,
  }
}

export function parseOrganizationSettingsInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) invalid('Informe as configurações da empresa.')
  const rawCnpj = (optionalText(body.cnpj, 'o CNPJ', 18) ?? '').replace(/\D/g, '')
  if (rawCnpj && !validCnpj(rawCnpj)) invalid('Informe um CNPJ válido.')
  const email = optionalText(body.email, 'um e-mail válido', 160) ?? ''
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) invalid('Informe um e-mail válido.')
  const state = (optionalText(body.state, 'a UF', 2) ?? '').toUpperCase()
  if (state && !/^[A-Z]{2}$/.test(state)) invalid('Informe uma UF com duas letras.')
  const timezone = optionalText(body.timezone, 'o fuso horário', 64) ?? 'America/Sao_Paulo'
  try {
    new Intl.DateTimeFormat('pt-BR', { timeZone: timezone }).format(new Date())
  } catch {
    invalid('Informe um fuso horário válido.')
  }
  return {
    name: requiredText(body.name, 'o nome da empresa', 120),
    tradeName: optionalText(body.tradeName, 'o nome fantasia', 120) ?? '',
    cnpj: rawCnpj,
    stateRegistration: optionalText(body.stateRegistration, 'a inscrição estadual', 32) ?? '',
    email,
    phone: optionalText(body.phone, 'o telefone', 32) ?? '',
    postalCode: (optionalText(body.postalCode, 'o CEP', 8) ?? '').replace(/\D/g, ''),
    street: optionalText(body.street, 'o logradouro', 120) ?? '',
    addressNumber: optionalText(body.addressNumber, 'o número', 20) ?? '',
    complement: optionalText(body.complement, 'o complemento', 80) ?? '',
    district: optionalText(body.district, 'o bairro', 80) ?? '',
    city: optionalText(body.city, 'a cidade', 80) ?? '',
    state,
    timezone,
    receiptTitle: optionalText(body.receiptTitle, 'o título do comprovante', 120) ?? 'SYSTEM S.A.',
    receiptFooter: optionalText(body.receiptFooter, 'a mensagem do comprovante', 240) ?? 'Obrigado pela preferência!',
    autoPrintReceipt: body.autoPrintReceipt === true,
  }
}

export function parseOrganizationUserInput(body, { editing = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) invalid('Informe os dados do usuário.')
  const name = requiredText(body.name, 'o nome do usuário', 80)
  const email = normalizedEmailForCommerce(body.email)
  const allowedRoles = new Set(['Administrador', 'Operador'])
  const role = body.role || 'Operador'
  if (!allowedRoles.has(role)) invalid('Selecione um perfil válido.')
  const status = body.status ?? 'active'
  if (!['active', 'disabled'].includes(status)) invalid('Selecione um status válido.')

  let password = null
  if (body.password !== undefined && body.password !== null && body.password !== '') {
    password = requiredText(body.password, 'a senha', 72)
    if (password.length < 8) invalid('A senha deve ter pelo menos 8 caracteres.')
  } else if (!editing) {
    invalid('Informe uma senha com pelo menos 8 caracteres.')
  }

  return { name, email, role, status, password }
}

function normalizedEmailForCommerce(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : ''
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
    invalid('Informe um endereço de e-mail válido.')
  }
  return email
}

export function parseCategoryInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) invalid('Informe os dados da categoria.')
  return { name: requiredText(body.name, 'o nome da categoria', 80) }
}

export function parseCustomerInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) invalid('Informe os dados do cliente.')
  const rawDocument = optionalText(body.document, 'o CPF ou CNPJ', 18) ?? ''
  const document = rawDocument.replace(/\D/g, '')
  if (document && !['11', '14'].includes(String(document.length))) {
    invalid('Informe um CPF com 11 dígitos ou CNPJ com 14 dígitos.')
  }
  const email = optionalText(body.email, 'um e-mail válido', 160) ?? ''
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) invalid('Informe um e-mail válido para o cliente.')
  const state = (optionalText(body.state, 'a UF', 2) ?? '').toUpperCase()
  if (state && !/^[A-Z]{2}$/.test(state)) invalid('Informe uma UF com duas letras.')
  return {
    name: requiredText(body.name, 'o nome do cliente', 120),
    document,
    email,
    phone: optionalText(body.phone, 'um telefone válido', 32) ?? '',
    postalCode: (optionalText(body.postalCode, 'o CEP', 8) ?? '').replace(/\D/g, ''),
    street: optionalText(body.street, 'o logradouro', 120) ?? '',
    addressNumber: optionalText(body.addressNumber, 'o número', 20) ?? '',
    complement: optionalText(body.complement, 'o complemento', 80) ?? '',
    district: optionalText(body.district, 'o bairro', 80) ?? '',
    city: optionalText(body.city, 'a cidade', 80) ?? '',
    state,
  }
}

export function parsePurchaseInput(body, { allowExplicitLineTotals = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    invalid('Informe os dados da nota de compra.')
  }
  if (!isUuid(body.supplierId)) invalid('Selecione um fornecedor válido.')
  if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 100) {
    invalid('Adicione entre 1 e 100 itens à nota de compra.')
  }

  const items = body.items.map((item) => {
    if (!item || typeof item !== 'object' || !isUuid(item.productId)) {
      invalid('A nota contém um produto inválido.')
    }
    const quantity = nonNegativeInteger(item.quantity, 'a quantidade comprada')
    if (quantity < 1 || quantity > MAX_STOCK) invalid('A quantidade comprada deve ser um inteiro positivo.')
    const unitCostCents = nonNegativeInteger(item.unitCostCents, 'o custo unitário')
    const lineTotalCents = item.lineTotalCents === undefined
      ? unitCostCents * quantity
      : allowExplicitLineTotals
        ? nonNegativeInteger(item.lineTotalCents, 'o total do item')
        : invalid('O total do item deve ser calculado pelo servidor.')
    const taxCents = nonNegativeInteger(item.taxCents ?? 0, 'os impostos do item')
    if (!Number.isSafeInteger(lineTotalCents)) invalid('O total de um item excede o limite permitido.')
    return {
      productId: item.productId.toLowerCase(),
      productCode: optionalText(item.productCode, 'o código do item', 64) ?? '',
      barcode: optionalText(item.barcode, 'o código de barras do item', 64) ?? '',
      quantity,
      unitCostCents,
      lineTotalCents,
      taxCents,
    }
  })

  const subtotalCents = items.reduce((sum, item) => sum + item.lineTotalCents, 0)
  const itemTaxCents = items.reduce((sum, item) => sum + item.taxCents, 0)
  const discountCents = nonNegativeInteger(body.discountCents ?? 0, 'o desconto da nota')
  if (discountCents > subtotalCents) invalid('O desconto da nota não pode superar o subtotal dos itens.')
  const taxCents = body.taxCents == null
    ? itemTaxCents
    : nonNegativeInteger(body.taxCents, 'os impostos da nota')
  const otherChargesCents = nonNegativeInteger(body.otherChargesCents ?? 0, 'os encargos da nota')
  const totalCents = subtotalCents - discountCents + taxCents + otherChargesCents
  if (!Number.isSafeInteger(totalCents) || totalCents <= 0) {
    invalid('O total da nota precisa ser positivo e estar dentro do limite permitido.')
  }

  let accessKey = optionalText(body.accessKey, 'a chave de acesso', 64)
  if (accessKey) {
    accessKey = accessKey.replace(/\D/g, '')
    if (!/^\d{44}$/.test(accessKey)) invalid('A chave de acesso da NF-e deve conter 44 dígitos.')
  }

  return {
    supplierId: body.supplierId.toLowerCase(),
    invoiceNumber: requiredText(body.invoiceNumber, 'o número da nota', 32),
    series: optionalText(body.series, 'a série', 10) ?? '1',
    accessKey,
    issuedAt: dateOnly(body.issuedAt, 'a data de emissão'),
    dueDate: dateOnly(body.dueDate, 'o vencimento'),
    source: body.source === 'xml' ? 'xml' : 'manual',
    items,
    subtotalCents,
    discountCents,
    taxCents,
    otherChargesCents,
    totalCents,
  }
}

export function parseSaleInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    invalid('Informe os dados da venda.')
  }
  if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 100) {
    invalid('Adicione entre 1 e 100 produtos à venda.')
  }
  if (!PAYMENT_METHODS.has(body.paymentMethod)) {
    invalid('Selecione uma forma de pagamento válida.')
  }

  const quantities = new Map()
  for (const item of body.items) {
    if (!item || typeof item !== 'object' || !isUuid(item.productId)) {
      invalid('A venda contém um produto inválido.')
    }
    const quantity = nonNegativeInteger(item.quantity, 'a quantidade')
    if (quantity < 1 || quantity > MAX_STOCK) {
      invalid('A quantidade deve ser um inteiro positivo dentro do limite permitido.')
    }
    const totalQuantity = (quantities.get(item.productId) || 0) + quantity
    if (totalQuantity > MAX_STOCK) invalid('A quantidade total do produto excede o limite permitido.')
    quantities.set(item.productId.toLowerCase(), totalQuantity)
  }

  return {
    items: [...quantities].map(([productId, quantity]) => ({ productId, quantity })),
    discountCents: nonNegativeInteger(body.discountCents ?? 0, 'o desconto'),
    paymentMethod: body.paymentMethod,
    amountReceivedCents: nonNegativeInteger(body.amountReceivedCents ?? 0, 'o valor recebido'),
  }
}
