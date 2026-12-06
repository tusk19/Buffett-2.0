import { afterEach, expect, test, vi } from 'vitest'
import { apiClient } from './apiClient'


afterEach(() => {
  vi.unstubAllGlobals()
})


test('API client returns typed data and sends session cookie', async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
    transactions: [], total: 0, page: 1, limit: 50,
  }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
  vi.stubGlobal('fetch', fetchMock)

  const result = await apiClient.list_transactions({ statement_id: 'abc', limit: 50 })

  expect(result.total).toBe(0)
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/transactions?limit=50&statement_id=abc',
    expect.objectContaining({ credentials: 'include' }),
  )
})


test('API client sends every statement in the current analysis set', async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
    transactions: [], total: 0, page: 1, limit: 50, categories: [],
  }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
  vi.stubGlobal('fetch', fetchMock)

  await apiClient.list_transactions({ statement_ids: ['first', 'second'] })

  expect(fetchMock).toHaveBeenCalledWith(
    '/api/transactions?statement_ids=first&statement_ids=second',
    expect.objectContaining({ credentials: 'include' }),
  )
})


test('API client shows server message without exposing a stack trace', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
    detail: 'В документе не найдены операции',
  }), { status: 422, headers: { 'Content-Type': 'application/json' } })))

  await expect(apiClient.list_statements()).rejects.toThrow('В документе не найдены операции')
})


test('API client explains a network failure in Russian', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))

  await expect(apiClient.get_dashboard_data()).rejects.toThrow('Нет соединения с сервером')
})
