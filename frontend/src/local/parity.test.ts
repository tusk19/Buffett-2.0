import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { beforeEach, expect, test, vi } from 'vitest'
import { apiClient } from '../apiclient/apiClient'

// Эталон создаёт серверная версия на Python: backend/scripts/make_browser_fixtures.py
const DIR = process.env.STATEMENTS_DIR ?? path.resolve(import.meta.dirname, '../../tests/statements')
const NAMES = readdirSync(DIR).filter((name) => name.endsWith('.pdf')).map((name) => name.slice(0, -4))

const reference = (name: string) => JSON.parse(readFileSync(path.join(DIR, `${name}.json`), 'utf8'))

/** В jsdom у файла нет arrayBuffer, в браузерах он есть. */
function statement(name: string): File {
  const bytes = new Uint8Array(readFileSync(path.join(DIR, `${name}.pdf`)))
  return Object.assign(new File([bytes], `${name}.pdf`, { type: 'application/pdf' }), { arrayBuffer: async () => bytes.slice().buffer })
}

vi.mock('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url', () => ({
  default: `file://${path.resolve('node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs')}`,
}))

/** Суммы сравниваются до миллионных: Python и браузер по-разному округляют последний двоичный знак. */
function rounded(value: unknown): unknown {
  if (typeof value === 'number') return Math.round(value * 1e6) / 1e6 + 0
  if (Array.isArray(value)) return value.map(rounded)
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, rounded(item)]))
  return value
}

let macro: unknown = null
beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url !== '/api/macro-indicators') throw new Error(`Лишний запрос: ${url}`)
    return new Response(JSON.stringify(macro))
  }))
})

test.each(NAMES)('%s: браузер считает так же, как сервер', async (name) => {
  const expected = reference(name)
  if (expected.error) {
    await expect(apiClient.upload_statement({ file: statement(name) })).rejects.toThrow()
    return
  }
  macro = expected.insights?.macro ?? null

  const upload = await apiClient.upload_statement({ file: statement(name) })
  const { transactions } = await apiClient.list_transactions({ limit: 10_000 })

  expect(upload.bank).toBe(expected.bank)
  expect(transactions.map(({ id: _id, statement_id: _statement, ...item }) => item)).toEqual(expected.transactions)
  expect(rounded(await apiClient.get_dashboard_data())).toEqual(rounded(expected.dashboard))
  if (expected.insights) expect(rounded(await apiClient.generate_insights())).toEqual(rounded(expected.insights))
  else await expect(apiClient.generate_insights()).rejects.toThrow('только переводы между своими счетами')
})

test('все 450 операций из 18 размеченных выписок на месте', () => {
  const labeled = NAMES.filter((name) => name.startsWith('labeled-'))
  if (process.env.STATEMENTS_DIR) return
  expect(labeled).toHaveLength(18)
  expect(labeled.reduce((sum, name) => sum + reference(name).transactions.length, 0)).toBe(450)
})
