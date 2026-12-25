import { generateInsights } from '../local/advisor'
import { buildDashboard } from '../local/analytics'
import { readPdfLines } from '../local/pdfText'
import { parseStatement } from '../local/statementParser'
import { addStatement, clearStatements, loadStatements } from '../local/storage'
import type {
  AnalyticsResponse,
  InsightsResponse,
  MacroIndicators,
  StatementListResponse,
  TransactionListResponse,
  UploadResponse,
} from './data-contracts'

/*
 * Выписка разбирается, считается и хранится в браузере.
 * К серверу уходит один запрос без данных посетителя: ставка и инфляция Банка России.
 */

const API_BASE = import.meta.env.VITE_API_BASE || '/api'
const MAX_FILE_SIZE = 10 * 1024 * 1024

interface QueryParams {
  limit?: number
  page?: number
  statement_id?: string
  statement_ids?: string[]
  search?: string
  category?: string
}

/** Операции выбранных выписок, новые сверху. */
function selectTransactions({ statement_id, statement_ids }: QueryParams) {
  const ids = statement_id ? [statement_id] : statement_ids
  return loadStatements()
    .filter((statement) => !ids || ids.includes(statement.id))
    .flatMap((statement) => statement.transactions)
    .sort((a, b) => (a.transaction_date === b.transaction_date ? 0 : a.transaction_date < b.transaction_date ? 1 : -1))
}

/** Банки пишут «ПЯТЕРОЧКА», люди ищут «пятёрочка». */
const searchable = (text: string | null | undefined) => (text ?? '').trim().toLowerCase().replace(/ё/g, 'е')

/** crypto.randomUUID есть не во всех браузерах, а номер нужен только внутри этого. */
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('')

async function readOperations(file: File) {
  if (file.size > MAX_FILE_SIZE) throw new Error('Файл больше 10 МБ. Скачайте выписку за меньший период.')
  const buffer = await file.arrayBuffer().catch((reason: unknown) => {
    throw new Error('Не удалось открыть файл. Выберите его ещё раз.', { cause: reason })
  })
  const data = new Uint8Array(buffer)
  if (String.fromCharCode(...data.slice(0, 4)) !== '%PDF') throw new Error('Это не PDF. Скачайте выписку из банка ещё раз.')
  let lines: string[]
  try {
    lines = await readPdfLines(data)
  } catch (reason) {
    const name = reason instanceof Error ? reason.name : ''
    if (name === 'PasswordException') throw new Error('PDF закрыт паролем. Скачайте выписку без пароля.')
    if (reason instanceof TypeError && !navigator.onLine) throw new Error('Нет соединения. Проверьте интернет и попробуйте ещё раз.')
    throw new Error('Не удалось прочитать выписку. Проверьте, что файл открывается, или обновите браузер.', { cause: reason })
  }
  if (!lines.length) throw new Error('В PDF нет текста. Похоже, это скан: скачайте выписку из приложения банка.')
  let parsed
  try {
    parsed = parseStatement(lines)
  } catch {
    throw new Error('Не удалось разобрать выписку. Возможно, этот формат пока не поддерживается.')
  }
  if (!parsed.operations.length) throw new Error('В документе не найдены операции. Возможно, этот формат выписки пока не поддерживается.')
  return parsed
}

export const apiClient = {
  list_transactions: async (params: QueryParams = {}, _signal?: AbortSignal): Promise<TransactionListResponse> => {
    const { page = 1, limit = 50, category } = params
    const all = selectTransactions(params)
    const search = searchable(params.search)
    const matching = all.filter((item) => (!search || searchable(item.description).includes(search)) && (!category || item.category === category))
    return {
      transactions: matching.slice((page - 1) * limit, page * limit),
      total: matching.length,
      page,
      limit,
      categories: [...new Set(all.map((item) => item.category).filter((name): name is string => Boolean(name)))].sort(),
    }
  },

  get_dashboard_data: async (params: QueryParams = {}, _signal?: AbortSignal): Promise<AnalyticsResponse> =>
    buildDashboard(selectTransactions(params)),

  list_statements: async (_signal?: AbortSignal): Promise<StatementListResponse> => ({
    statements: loadStatements()
      .map(({ transactions: _, ...statement }) => statement)
      .sort((a, b) => (a.uploaded_at < b.uploaded_at ? 1 : -1)),
  }),

  upload_statement: async ({ file }: { file: File }): Promise<UploadResponse> => {
    const { bank, operations } = await readOperations(file)
    const id = newId()
    addStatement({
      id,
      filename: file.name,
      uploaded_at: new Date().toISOString(),
      status: 'processed',
      transactions: operations.map((operation) => ({ ...operation, id: newId(), statement_id: id })),
    })
    return {
      statement_id: id,
      filename: file.name,
      bank,
      transaction_count: operations.length,
      message: `Выписка обработана: найдено операций — ${operations.length}`,
    }
  },

  generate_insights: async (statementId?: string, signal?: AbortSignal, statementIds?: string[]): Promise<InsightsResponse> => {
    const transactions = selectTransactions({ statement_id: statementId, statement_ids: statementIds })
    if (!transactions.length) throw new Error('Сначала загрузите выписку с операциями')
    // Без ставки и инфляции пропадёт только один совет, остальные считаются как обычно.
    const macro = await apiClient.get_macro_indicators(signal).catch(() => null)
    signal?.throwIfAborted()
    return generateInsights(transactions, macro)
  },

  get_macro_indicators: async (signal?: AbortSignal): Promise<MacroIndicators> => {
    const response = await fetch(`${API_BASE}/macro-indicators`, { signal, credentials: 'omit' })
    if (!response.ok) throw new Error('Не удалось получить показатели Банка России. Попробуйте позже.')
    return response.json()
  },

  delete_session_data: async (): Promise<{ deleted_statements: number; message: string }> => ({
    deleted_statements: clearStatements(),
    message: 'Загруженные данные удалены',
  }),
}
