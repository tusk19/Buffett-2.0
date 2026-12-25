import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { addStatement } from '../local/storage'
import { apiClient } from './apiClient'

const fetchMock = vi.fn()

function save(id: string, day: string, description: string) {
  addStatement({
    id,
    filename: `${id}.pdf`,
    uploaded_at: `2026-12-${day}T10:00:00.000Z`,
    status: 'processed',
    transactions: [
      { id: `${id}-1`, statement_id: id, transaction_date: `2026-11-${day}T10:00:00`, amount: -100, balance: null, category: 'Супермаркеты', description },
    ],
  })
}

const pdf = (text: string) => Object.assign(new File([text], 'x.pdf'), { arrayBuffer: async () => new TextEncoder().encode(text).buffer })

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('отчёт, операции и список выписок не обращаются к серверу', async () => {
  save('first', '01', 'ПЯТЕРОЧКА')
  save('second', '02', 'Ашан')

  expect((await apiClient.get_dashboard_data()).total_expenses).toBe(200)
  expect((await apiClient.get_dashboard_data({ statement_id: 'first' })).total_expenses).toBe(100)
  expect((await apiClient.list_transactions({ statement_ids: ['second'] })).total).toBe(1)
  expect((await apiClient.list_transactions()).transactions.map((item) => item.id)).toEqual(['second-1', 'first-1'])
  expect((await apiClient.list_transactions({ search: 'пятёрочка' })).total).toBe(1)
  expect((await apiClient.list_statements()).statements.map((item) => item.id)).toEqual(['second', 'first'])
  expect(fetchMock).not.toHaveBeenCalled()
})

test('для советов у сервера запрашиваются только ставка и инфляция', async () => {
  save('first', '01', 'ПЯТЕРОЧКА')
  fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))

  const insights = await apiClient.generate_insights()

  expect(insights.macro).toBeNull()
  expect(insights.tips.length).toBeGreaterThan(0)
  expect(fetchMock.mock.calls).toEqual([['/api/macro-indicators', { signal: undefined, credentials: 'omit' }]])
})

test('удаление стирает выписки из браузера', async () => {
  save('first', '01', 'ПЯТЕРОЧКА')

  expect((await apiClient.delete_session_data()).deleted_statements).toBe(1)
  expect(localStorage.length).toBe(0)
  expect((await apiClient.list_transactions()).total).toBe(0)
})

test('если хранилище запрещено, отчёт живёт до закрытия вкладки', async () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('Нет места', 'QuotaExceededError') })
  save('first', '01', 'ПЯТЕРОЧКА')

  expect((await apiClient.list_transactions()).total).toBe(1)
  expect((await apiClient.delete_session_data()).deleted_statements).toBe(1)
  expect((await apiClient.list_transactions()).total).toBe(0)
})

test('не PDF отклоняется с понятным текстом', async () => {
  await expect(apiClient.upload_statement({ file: pdf('hello') })).rejects.toThrow('Это не PDF')
})
