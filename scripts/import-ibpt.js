import 'dotenv/config'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { pool } from '../server/database.js'

function normalizeHeader(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
}

function parseCsv(text) {
  const separator = text.includes(';') && !text.includes(',') ? ';' : ','
  const rows = []
  let row = []
  let field = ''
  let quoted = false

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (char === '"') {
      if (quoted && text[index + 1] === '"') {
        field += '"'
        index += 1
      } else {
        quoted = !quoted
      }
    } else if (char === separator && !quoted) {
      row.push(field)
      field = ''
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && text[index + 1] === '\n') index += 1
      row.push(field)
      if (row.some((value) => value.trim() !== '')) rows.push(row)
      row = []
      field = ''
    } else {
      field += char
    }
  }
  row.push(field)
  if (row.some((value) => value.trim() !== '')) rows.push(row)

  if (rows.length < 2) throw new Error('O arquivo não contém cabeçalho e registros.')
  const headers = rows[0].map(normalizeHeader)
  return rows.slice(1).map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index]?.trim() ?? ''])))
}

function getValue(record, ...names) {
  for (const name of names) {
    if (record[name] !== undefined && record[name] !== '') return record[name]
  }
  return ''
}

function getEntry(record, ...names) {
  for (const name of names) {
    if (record[name] !== undefined && record[name] !== '') return [record[name], name]
  }
  return ['', '']
}

function bps(value, label, alreadyBps = false) {
  const normalized = String(value).trim().replace(',', '.').replace(/%|bps/gi, '').trim()
  const number = Number(normalized)
  if (!Number.isFinite(number) || number < 0) throw new Error(`Valor inválido para ${label}.`)
  const result = alreadyBps || String(normalized).endsWith('bps')
    ? Math.round(number)
    : Math.round(number * 100)
  if (result > 10_000_000) throw new Error(`Valor excede o limite permitido para ${label}.`)
  return result
}

function dateOnly(value, label) {
  const text = String(value).trim()
  const match = text.match(/^(\d{4})[-/](\d{2})[-/](\d{2})$/)
  if (match) return `${match[1]}-${match[2]}-${match[3]}`
  const brazilMatch = text.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/)
  if (brazilMatch) return `${brazilMatch[3]}-${brazilMatch[2]}-${brazilMatch[1]}`
  throw new Error(`Data inválida para ${label}: ${text}`)
}

const filePath = process.argv[2]
if (!filePath) throw new Error('Informe o arquivo CSV ou JSON: npm.cmd run db:import-ibpt -- caminho\\para\\ibpt.csv')

const text = await readFile(filePath, 'utf8')
let records
if (filePath.toLowerCase().endsWith('.json')) {
  const parsed = JSON.parse(text)
  records = Array.isArray(parsed) ? parsed : parsed.records || parsed.data || []
  if (!Array.isArray(records)) throw new Error('JSON inválido: esperado um array ou objeto com records/data.')
  records = records.map((record) => Object.fromEntries(Object.entries(record).map(([key, value]) => [normalizeHeader(key), value])))
} else {
  records = parseCsv(text)
}

if (records.length === 0) throw new Error('Nenhum registro IBPT encontrado.')
let imported = 0
const client = await pool.connect()
try {
  await client.query('BEGIN')
  for (const record of records) {
    const ncm = String(getValue(record, 'ncm', 'codigo_ncm', 'ncmsh')).replace(/\D/g, '')
    if (!/^\d{8}$/.test(ncm)) throw new Error(`NCM inválido: ${ncm || 'vazio'}`)

    const [federalValue, federalName] = getEntry(record, 'aliquota_federal', 'aliquota_federal_bps')
    const [stateValue, stateName] = getEntry(record, 'aliquota_estadual', 'aliquota_estadual_bps')
    const [municipalValue, municipalName] = getEntry(record, 'aliquota_municipal', 'aliquota_municipal_bps')
    const [cbsValue, cbsName] = getEntry(record, 'aliquota_cbs', 'aliquota_cbs_bps')
    const [ibsValue, ibsName] = getEntry(record, 'aliquota_ibs', 'aliquota_ibs_bps')
    const federal = bps(federalValue, 'alíquota federal', federalName.endsWith('_bps'))
    const state = bps(stateValue, 'alíquota estadual', stateName.endsWith('_bps'))
    const municipal = bps(municipalValue, 'alíquota municipal', municipalName.endsWith('_bps'))
    const cbs = bps(cbsValue || 0, 'alíquota CBS', cbsName.endsWith('_bps'))
    const ibs = bps(ibsValue || 0, 'alíquota IBS', ibsName.endsWith('_bps'))
    const vigenciaInicio = dateOnly(getValue(record, 'vigencia_inicio', 'vigencia'), 'vigência inicial')
    const vigenciaFim = dateOnly(getValue(record, 'vigencia_fim', 'vigencia_final') || vigenciaInicio, 'vigência final')

    await client.query(
      `INSERT INTO ibpt_rates
         (id, ncm, aliquota_federal_bps, aliquota_estadual_bps, aliquota_municipal_bps,
          aliquota_cbs_bps, aliquota_ibs_bps, vigencia_inicio, vigencia_fim, chave, versao, origem)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       ON CONFLICT (ncm, vigencia_inicio, vigencia_fim)
       DO UPDATE SET aliquota_federal_bps=EXCLUDED.aliquota_federal_bps,
                     aliquota_estadual_bps=EXCLUDED.aliquota_estadual_bps,
                     aliquota_municipal_bps=EXCLUDED.aliquota_municipal_bps,
                     aliquota_cbs_bps=EXCLUDED.aliquota_cbs_bps,
                     aliquota_ibs_bps=EXCLUDED.aliquota_ibs_bps,
                     chave=EXCLUDED.chave, versao=EXCLUDED.versao,
                     origem=EXCLUDED.origem, updated_at=NOW()`,
      [randomUUID(), ncm, federal, state, municipal, cbs, ibs, vigenciaInicio, vigenciaFim,
        String(getValue(record, 'chave') || ''), String(getValue(record, 'versao', 'version') || ''),
        String(getValue(record, 'origem') || 'IBPT')],
    )
    imported += 1
  }
  await client.query('COMMIT')
  console.log(`${imported} registro(s) IBPT importado(s).`)
} catch (error) {
  await client.query('ROLLBACK')
  throw error
} finally {
  client.release()
  await pool.end()
}
