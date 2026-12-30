import assert from 'node:assert/strict'
import test from 'node:test'
import {
  parseFinancialEntryInput,
  parseProductInput,
  parsePurchaseInput,
  parseSaleInput,
  parseStockAdjustmentInput,
  parseSupplierInput,
} from './commerce-validation.js'
import { parseNFeXml } from './nfe-xml.js'
import { parseLogin, parseOrganizationRequest } from './validation.js'

test('organization requests normalize email and trim names', () => {
  assert.deepEqual(
    parseOrganizationRequest({
      name: '  Ana Silva ',
      companyName: '  Mercado Central ',
      email: ' ANA@EXAMPLE.COM ',
      password: 'a-secure-password',
    }),
    {
      name: 'Ana Silva',
      companyName: 'Mercado Central',
      email: 'ana@example.com',
      password: 'a-secure-password',
    },
  )
})

test('organization requests reject invalid emails and passwords over bcrypt byte limit', () => {
  assert.throws(
    () => parseOrganizationRequest({
      name: 'Ana',
      companyName: 'Mercado',
      email: 'invalid',
      password: 'a-secure-password',
    }),
    /e-mail válido/,
  )
  assert.throws(
    () => parseOrganizationRequest({
      name: 'Ana',
      companyName: 'Mercado',
      email: 'ana@example.com',
      password: 'á'.repeat(37),
    }),
    /72 bytes/,
  )
})

test('login normalizes email but preserves password exactly', () => {
  assert.deepEqual(parseLogin({ email: 'USER@EXAMPLE.COM', password: ' passphrase ' }), {
    email: 'user@example.com',
    password: ' passphrase ',
  })
  assert.throws(
    () => parseLogin({ email: 'user@example.com', password: 'á'.repeat(37) }),
    /72 bytes/,
  )
})

test('product input preserves valid numeric fields and rejects negative stock', () => {
  assert.deepEqual(
    parseProductInput({
      name: ' Arroz ',
      barcode: '',
      category: ' Mercearia ',
      ncm: '21069090',
      costCents: 500,
      priceCents: 750,
      stock: 10,
      minStock: 2,
    }),
    {
      name: 'Arroz',
      barcode: null,
      category: 'Mercearia',
      ncm: '21069090',
      costCents: 500,
      priceCents: 750,
      stock: 10,
      minStock: 2,
      expectedVersion: null,
    },
  )
  assert.throws(
    () => parseProductInput({
      name: 'Arroz',
      ncm: '123',
      costCents: 500,
      priceCents: 750,
      stock: 10,
      minStock: 0,
    }),
    /NCM válido com 8 dígitos/,
  )
  assert.throws(
    () => parseProductInput({
      name: 'Arroz',
      costCents: 500,
      priceCents: 750,
      stock: -1,
      minStock: 0,
    }),
    /estoque válido/,
  )
})

test('sale input aggregates duplicate lines and rejects invalid product identifiers', () => {
  const productId = 'c5a5e118-4c94-4a2d-a637-5f8c5016d201'
  assert.deepEqual(
    parseSaleInput({
      items: [{ productId: productId.toUpperCase(), quantity: 1 }, { productId, quantity: 2 }],
      paymentMethod: 'cash',
      amountReceivedCents: 1000,
      discountCents: 0,
    }).items,
    [{ productId, quantity: 3 }],
  )
  assert.throws(
    () => parseSaleInput({
      items: [{ productId: 'other-company-product', quantity: 1 }],
      paymentMethod: 'cash',
    }),
    /produto inválido/,
  )
})

test('financial entry validates amount and pending due date', () => {
  assert.deepEqual(
    parseFinancialEntryInput({
      entryType: 'expense',
      amountCents: 1250,
      description: 'Energia elétrica',
      paymentStatus: 'pending',
      dueDate: '2027-01-15',
      paymentMethod: null,
    }),
    {
      entryType: 'expense',
      amountCents: 1250,
      paymentMethod: null,
      description: 'Energia elétrica',
      paymentStatus: 'pending',
      dueDate: '2027-01-15',
      categoryId: null,
    },
  )
  assert.throws(
    () => parseFinancialEntryInput({ entryType: 'income', amountCents: 0, description: 'Venda avulsa', paymentStatus: 'paid' }),
    /maior que zero/,
  )
  assert.throws(
    () => parseFinancialEntryInput({ entryType: 'expense', amountCents: 500, description: 'Aluguel', paymentStatus: 'pending' }),
    /vencimento/,
  )
})

test('stock adjustment accepts signed quantities and requires a valid reason', () => {
  const productId = 'c5a5e118-4c94-4a2d-a637-5f8c5016d201'
  assert.deepEqual(
    parseStockAdjustmentInput({
      productId: productId.toUpperCase(),
      quantityDelta: -3,
      note: '  Contagem física  ',
    }),
    { productId, quantityDelta: -3, note: 'Contagem física' },
  )
  assert.throws(
    () => parseStockAdjustmentInput({ productId, quantityDelta: 0, note: 'Inventário' }),
    /quantidade inteira positiva/,
  )
  assert.throws(
    () => parseStockAdjustmentInput({ productId, quantityDelta: 1, note: ' ' }),
    /motivo do ajuste/,
  )
})

test('supplier input validates CNPJ and normalizes fiscal address', () => {
  assert.deepEqual(
    parseSupplierInput({
      name: ' Distribuidora Central ',
      cnpj: '11.222.333/0001-81',
      state: 'sp',
      city: 'São Paulo',
    }),
    {
      name: 'Distribuidora Central',
      cnpj: '11222333000181',
      stateRegistration: '',
      email: '',
      phone: '',
      postalCode: '',
      street: '',
      addressNumber: '',
      complement: '',
      district: '',
      city: 'São Paulo',
      state: 'SP',
    },
  )
  assert.throws(
    () => parseSupplierInput({ name: 'Inválido', cnpj: '11111111111111' }),
    /CNPJ válido/,
  )
})

test('purchase input reconciles subtotal, tax, discount, and charges', () => {
  const input = {
    supplierId: 'c5a5e118-4c94-4a2d-a637-5f8c5016d201',
    invoiceNumber: '1001',
    series: '1',
    issuedAt: '2026-12-01',
    dueDate: '2027-01-01',
    discountCents: 100,
    otherChargesCents: 200,
    items: [{
      productId: 'c5a5e118-4c94-4a2d-a637-5f8c5016d202',
      quantity: 2,
      unitCostCents: 500,
      taxCents: 50,
    }],
  }
  const purchase = parsePurchaseInput(input)
  assert.equal(purchase.subtotalCents, 1000)
  assert.equal(purchase.totalCents, 1150)
  assert.throws(
    () => parsePurchaseInput({ ...input, dueDate: '2027-02-30' }),
    /data válida/,
  )
})

test('NF-e XML parser reads invoice totals and linked-product identifiers', () => {
  const key = '35260311222333000181550010000001001234567890'
  const xml = `<nfeProc><NFe><infNFe Id="NFe${key}"><ide><nNF>100</nNF><serie>1</serie><dhEmi>2026-12-01T10:00:00-03:00</dhEmi></ide><emit><CNPJ>11222333000181</CNPJ></emit><det nItem="1"><prod><cProd>BI01</cProd><cEAN>7891234567895</cEAN><xProd>Biscoito</xProd><qCom>2</qCom><vUnCom>5.00</vUnCom><vProd>10.00</vProd></prod><imposto><vTotTrib>1.00</vTotTrib></imposto></det><total><ICMSTot><vProd>10.00</vProd><vDesc>1.00</vDesc><vFrete>2.00</vFrete><vSeg>0.00</vSeg><vOutro>0.00</vOutro><vNF>12.00</vNF></ICMSTot></total></infNFe></NFe></nfeProc>`
  const parsed = parseNFeXml(xml)
  assert.equal(parsed.supplierCnpj, '11222333000181')
  assert.equal(parsed.accessKey, key)
  assert.equal(parsed.items[0].barcode, '7891234567895')
  assert.equal(parsed.subtotalCents, 1000)
  assert.equal(parsed.discountCents, 100)
  assert.equal(parsed.otherChargesCents, 200)
  assert.equal(parsed.taxCents, 100)
  assert.equal(parsed.totalCents, 1200)
  const withInstallments = xml.replace(
    '</infNFe>',
    '<cobr><dup><nDup>001</nDup><dVenc>2027-01-01</dVenc></dup><dup><nDup>002</nDup><dVenc>2027-02-01</dVenc></dup></cobr></infNFe>',
  )
  assert.throws(() => parseNFeXml(withInstallments), /parcelas múltiplas/)
})
