import { XMLParser, XMLValidator } from 'fast-xml-parser'

const MAX_XML_BYTES = 2 * 1024 * 1024
const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  parseTagValue: false,
  trimValues: true,
})

function first(value) {
  return Array.isArray(value) ? value[0] : value
}

function cents(value, label, fallback = 0) {
  if (value === undefined || value === null || value === '') return fallback
  const amount = Number(value)
  const result = Math.round(amount * 100)
  if (!Number.isFinite(amount) || amount < 0 || !Number.isSafeInteger(result)) {
    throw new Error(`A NF-e contém ${label} inválido.`)
  }
  return result
}

function requiredValue(value, label) {
  const text = String(value ?? '').trim()
  if (!text) throw new Error(`A NF-e não informa ${label}.`)
  return text
}

export function parseNFeXml(xml) {
  if (typeof xml !== 'string' || !xml.trim()) throw new Error('Selecione um arquivo XML de NF-e válido.')
  if (Buffer.byteLength(xml, 'utf8') > MAX_XML_BYTES) throw new Error('O XML da NF-e excede o limite de 2 MB.')

  const validation = XMLValidator.validate(xml)
  if (validation !== true) throw new Error('O arquivo XML da NF-e está malformado.')

  let document
  try {
    const parsed = parser.parse(xml)
    document = first(parsed.nfeProc)?.NFe || parsed.NFe
  } catch {
    throw new Error('Não foi possível interpretar o XML da NF-e.')
  }

  const invoice = first(document?.infNFe)
  if (!invoice) throw new Error('O XML não contém uma NF-e reconhecida.')
  const identification = first(invoice.ide) || {}
  const issuer = first(invoice.emit) || {}
  const total = first(first(invoice.total)?.ICMSTot) || {}
  const rawItems = invoice.det === undefined ? [] : Array.isArray(invoice.det) ? invoice.det : [invoice.det]
  if (rawItems.length === 0 || rawItems.length > 100) {
    throw new Error('A NF-e deve conter entre 1 e 100 itens para importação.')
  }

  const items = rawItems.map((detail) => {
    const product = first(detail.prod) || {}
    const quantity = Number(product.qCom)
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      throw new Error(`O item ${product.cProd || ''} tem quantidade fracionária ou inválida; ajuste-o manualmente.`)
    }
    const lineTotalCents = cents(product.vProd, 'total de item')
    const unitCostCents = cents(product.vUnCom, 'custo unitário')
    const barcodeValue = String(product.cEAN || product.cEANTrib || '').trim()
    const barcode = /^\d{8,14}$/.test(barcodeValue) ? barcodeValue : ''
    const taxInfo = first(detail.imposto)?.vTotTrib

    return {
      productCode: String(product.cProd || '').trim(),
      barcode,
      productName: String(product.xProd || '').trim(),
      quantity,
      unitCostCents,
      lineTotalCents,
      taxCents: cents(taxInfo, 'tributo do item'),
    }
  })

  const subtotalCents = total.vProd === undefined
    ? items.reduce((sum, item) => sum + item.lineTotalCents, 0)
    : cents(total.vProd, 'subtotal da nota')
  const itemSubtotalCents = items.reduce((sum, item) => sum + item.lineTotalCents, 0)
  if (subtotalCents !== itemSubtotalCents) {
    throw new Error('O subtotal dos itens não confere com o total declarado pela NF-e.')
  }
  const discountCents = cents(total.vDesc, 'desconto da nota')
  const otherChargesCents = cents(total.vFrete, 'frete')
    + cents(total.vSeg, 'seguro')
    + cents(total.vOutro, 'outras despesas')
  const totalCents = cents(total.vNF, 'valor total da nota')
  const taxCents = totalCents - subtotalCents + discountCents - otherChargesCents
  if (!Number.isSafeInteger(taxCents) || taxCents < 0) {
    throw new Error('O total da NF-e não reconcilia com itens, desconto e encargos; confira o documento antes de lançar.')
  }

  const protocolKey = first(first(first(document?.protNFe)?.infProt)?.chNFe)
  const xmlId = String(invoice['@_Id'] || '').replace(/^NFe/, '')
  const accessKey = /^\d{44}$/.test(xmlId) ? xmlId : String(protocolKey || '')
  const issueTimestamp = String(identification.dhEmi || identification.dEmi || '').slice(0, 10)
  const rawInstallments = first(invoice.cobr)?.dup
  const installments = rawInstallments === undefined
    ? []
    : Array.isArray(rawInstallments) ? rawInstallments : [rawInstallments]
  if (installments.length > 1) {
    throw new Error('Esta NF-e possui parcelas múltiplas; lance-a manualmente até o contas a pagar suportar parcelas.')
  }
  const dueDate = String(first(installments)?.dVenc || issueTimestamp).slice(0, 10)

  return {
    supplierCnpj: String(issuer.CNPJ || '').replace(/\D/g, ''),
    invoiceNumber: requiredValue(identification.nNF, 'o número'),
    series: requiredValue(identification.serie, 'a série'),
    accessKey: /^\d{44}$/.test(accessKey) ? accessKey : null,
    issuedAt: issueTimestamp,
    dueDate,
    items,
    subtotalCents,
    discountCents,
    taxCents,
    otherChargesCents,
    totalCents,
  }
}