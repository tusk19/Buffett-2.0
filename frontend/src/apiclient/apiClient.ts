import type {
  AnalyticsResponse,
  InsightsResponse,
  MacroIndicators,
  StatementListResponse,
  TransactionListResponse,
  UploadResponse,
} from './data-contracts'

const API_BASE = import.meta.env.VITE_API_BASE || '/api'

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      credentials: 'include',
    })
    const text = await response.text()
    let data: unknown = null
    if (text) {
      try {
        data = JSON.parse(text)
      } catch {
        if (response.ok) throw new Error('Сервер вернул нечитаемый ответ')
      }
    }
    if (!response.ok) {
      const detail = typeof data === 'object' && data !== null && 'detail' in data
        ? (data as { detail?: unknown }).detail
        : null
      const message = typeof detail === 'string'
        ? detail
        : 'Не удалось выполнить запрос. Попробуйте ещё раз.'
      throw new Error(message)
    }
    return data as T
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error('Нет соединения с сервером. Проверьте, запущен ли backend.')
    }
    throw error
  }
}

interface QueryParams {
  limit?: number
  page?: number
  statement_id?: string
  statement_ids?: string[]
  search?: string
  category?: string
}

function queryString(params: QueryParams): string {
  const query = new URLSearchParams()
  if (params.limit) query.set('limit', String(params.limit))
  if (params.page) query.set('page', String(params.page))
  if (params.statement_id) query.set('statement_id', params.statement_id)
  params.statement_ids?.forEach((id) => query.append('statement_ids', id))
  if (params.search) query.set('search', params.search)
  if (params.category) query.set('category', params.category)
  const value = query.toString()
  return value ? `?${value}` : ''
}

export const apiClient = {
  list_transactions: (params: QueryParams = {}, signal?: AbortSignal) =>
    request<TransactionListResponse>(`/transactions${queryString(params)}`, { signal }),

  get_dashboard_data: (params: QueryParams = {}, signal?: AbortSignal) =>
    request<AnalyticsResponse>(`/dashboard-data${queryString(params)}`, { signal }),

  list_statements: (signal?: AbortSignal) =>
    request<StatementListResponse>('/statements', { signal }),

  upload_statement: ({ file }: { file: File }) => {
    const form = new FormData()
    form.append('file', file)
    return request<UploadResponse>('/upload-statement', { method: 'POST', body: form })
  },

  generate_insights: (statementId?: string, signal?: AbortSignal, statementIds?: string[]) =>
    request<InsightsResponse>(`/generate-insights${queryString({ statement_id: statementId, statement_ids: statementIds })}`, { method: 'POST', signal }),

  get_macro_indicators: (signal?: AbortSignal) =>
    request<MacroIndicators>('/macro-indicators', { signal }),

  delete_session_data: () =>
    request<{ deleted_statements: number; message: string }>('/session-data', { method: 'DELETE' }),
}
