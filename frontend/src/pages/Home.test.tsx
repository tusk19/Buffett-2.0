import { beforeEach, expect, test, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import Home from './Home'
import { apiClient } from '../apiclient/apiClient'

vi.mock('../apiclient/apiClient', () => ({
  apiClient: {
    list_transactions: vi.fn(),
    get_dashboard_data: vi.fn(),
    list_statements: vi.fn(),
    upload_statement: vi.fn(),
    generate_insights: vi.fn(),
    get_macro_indicators: vi.fn(),
    delete_session_data: vi.fn(),
  },
}))

const dashboard = {
  total_income: 1000,
  total_expenses: 100,
  net_balance: 900,
  savings_rate: 90,
  category_breakdown: [{ category: 'Супермаркеты', amount: 100, percentage: 100 }],
  daily_history: [
    { date: '2026-10-02', income: 1000, expense: 0 },
    { date: '2026-10-30', income: 0, expense: 100 },
  ],
}

const operations = {
  transactions: [{
    id: 'op-1',
    statement_id: 'statement-old',
    transaction_date: '2026-10-30T12:00:00',
    amount: -100,
    category: 'Супермаркеты',
    description: 'ПЯТЕРОЧКА',
    balance: null,
  }],
  total: 2,
  page: 1,
  limit: 25,
  categories: ['Зарплата', 'Супермаркеты'],
}

const oldStatement = { id: 'statement-old', filename: 'old.pdf', uploaded_at: '2026-11-09T10:00:00', status: 'completed' }

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(apiClient.list_transactions).mockResolvedValue(operations)
  vi.mocked(apiClient.get_dashboard_data).mockResolvedValue(dashboard)
  vi.mocked(apiClient.list_statements).mockResolvedValue({ statements: [oldStatement] })
  vi.mocked(apiClient.generate_insights).mockReturnValue(new Promise(() => {}))
  vi.mocked(apiClient.get_macro_indicators).mockReturnValue(new Promise(() => {}))
})


test('first visit without statements shows the welcome screen', async () => {
  vi.mocked(apiClient.list_statements).mockResolvedValue({ statements: [] })
  vi.mocked(apiClient.list_transactions).mockResolvedValue({ ...operations, transactions: [], total: 0, categories: [] })
  render(<Home />)

  expect(await screen.findByRole('heading', { level: 1, name: 'Куда ушли деньги за месяц' })).toBeInTheDocument()
  expect(screen.getByLabelText('Выберите PDF-файл')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Удалить данные' })).not.toBeInTheDocument()
})


test('loaded statement shows summary, period and operations', async () => {
  render(<Home />)

  expect(await screen.findByText('old.pdf · 2–30 октября 2026 · 2 операции')).toBeInTheDocument()
  expect(screen.getByText('Осталось после всех трат')).toBeInTheDocument()
  expect(await screen.findByText('ПЯТЕРОЧКА')).toBeInTheDocument()
  expect(screen.getByRole('option', { name: 'Зарплата' })).toBeInTheDocument()
  expect(apiClient.list_transactions).toHaveBeenCalledWith(
    { page: 1, limit: 25, statement_id: undefined, search: '', category: '' },
    expect.any(AbortSignal),
  )
})


test('main upload starts a fresh set and ignores eight historical statements', async () => {
  const historical = Array.from({ length: 8 }, (_, index) => ({
    id: `historical-${index}`,
    filename: `historical-${index}.pdf`,
    uploaded_at: '2026-11-09T10:00:00',
    status: 'completed',
  }))
  let stored = historical
  vi.mocked(apiClient.list_statements).mockImplementation(async () => ({ statements: stored }))
  vi.mocked(apiClient.upload_statement).mockImplementation(async ({ file }) => {
    const number = stored.length - historical.length + 1
    const statement = { id: `current-${number}`, filename: file.name, uploaded_at: '2026-11-10T10:00:00', status: 'completed' }
    stored = [...stored, statement]
    return { statement_id: statement.id, filename: file.name, bank: 'Сбербанк', transaction_count: 2, message: 'Готово' }
  })
  render(<Home />)
  await screen.findByText('ПЯТЕРОЧКА')

  fireEvent.click(screen.getByRole('button', { name: 'На главную' }))
  fireEvent.change(screen.getByLabelText('Выберите PDF-файл'), {
    target: { files: [new File(['%PDF'], 'current-1.pdf', { type: 'application/pdf' })] },
  })
  await waitFor(() => expect(apiClient.list_transactions).toHaveBeenLastCalledWith(
    { page: 1, limit: 25, statement_id: 'current-1', search: '', category: '' },
    expect.any(AbortSignal),
  ))
  expect(apiClient.get_dashboard_data).toHaveBeenLastCalledWith(
    { statement_id: 'current-1' },
    expect.any(AbortSignal),
  )

  fireEvent.click(screen.getByRole('button', { name: 'Добавить ещё выписку' }))
  fireEvent.change(screen.getByLabelText('Выберите PDF-файл'), {
    target: { files: [new File(['%PDF'], 'current-2.pdf', { type: 'application/pdf' })] },
  })
  await waitFor(() => expect(apiClient.list_transactions).toHaveBeenLastCalledWith(
    { page: 1, limit: 25, statement_id: undefined, statement_ids: ['current-1', 'current-2'], search: '', category: '' },
    expect.any(AbortSignal),
  ))
  expect(apiClient.get_dashboard_data).toHaveBeenLastCalledWith(
    { statement_id: undefined, statement_ids: ['current-1', 'current-2'] },
    expect.any(AbortSignal),
  )
  await waitFor(() => expect(apiClient.generate_insights).toHaveBeenLastCalledWith(
    undefined,
    expect.any(AbortSignal),
    ['current-1', 'current-2'],
  ))
  const select = screen.getByLabelText('Выписка для анализа') as HTMLSelectElement
  expect(Array.from(select.options).map((option) => option.textContent)).toEqual([
    'Все выписки вместе', 'current-1.pdf', 'current-2.pdf',
  ])
})


test('statement header button opens upload for another bank', async () => {
  render(<Home />)
  await screen.findByText('ПЯТЕРОЧКА')

  const addButton = screen.getByRole('button', { name: 'Добавить ещё выписку' })
  expect(document.querySelector('.statement-head')).toContainElement(addButton)
  fireEvent.click(addButton)

  expect(screen.getByLabelText('Выберите PDF-файл')).toBeInTheDocument()
})


test('home button returns to upload screen without deleting statements', async () => {
  render(<Home />)
  await screen.findByText('ПЯТЕРОЧКА')

  fireEvent.click(screen.getByRole('button', { name: 'На главную' }))

  expect(await screen.findByRole('heading', { name: 'Куда ушли деньги за месяц' })).toBeInTheDocument()
  expect(screen.getByLabelText('Выберите PDF-файл')).toBeInTheDocument()
  expect(apiClient.delete_session_data).not.toHaveBeenCalled()

  fireEvent.click(screen.getByRole('button', { name: 'Вернуться к анализу' }))
  expect(await screen.findByText('ПЯТЕРОЧКА')).toBeInTheDocument()
})


test('search and category filter are sent to the server', async () => {
  render(<Home />)
  await screen.findByText('ПЯТЕРОЧКА')

  fireEvent.change(screen.getByLabelText('Поиск по операциям'), { target: { value: 'пятёр' } })
  await waitFor(() => expect(apiClient.list_transactions).toHaveBeenLastCalledWith(
    { page: 1, limit: 25, statement_id: undefined, search: 'пятёр', category: '' },
    expect.any(AbortSignal),
  ))

  fireEvent.change(screen.getByLabelText('Категория'), { target: { value: 'Супермаркеты' } })
  await waitFor(() => expect(apiClient.list_transactions).toHaveBeenLastCalledWith(
    { page: 1, limit: 25, statement_id: undefined, search: 'пятёр', category: 'Супермаркеты' },
    expect.any(AbortSignal),
  ))
})


test('adding a statement combines only the current analysis set', async () => {
  vi.mocked(apiClient.upload_statement).mockResolvedValue({ statement_id: 'statement-new', filename: 'new.pdf', bank: 'Сбербанк', transaction_count: 2, message: 'Готово' })
  render(<Home />)
  await screen.findByText('ПЯТЕРОЧКА')

  vi.mocked(apiClient.list_statements).mockResolvedValue({
    statements: [oldStatement, { id: 'statement-new', filename: 'new.pdf', uploaded_at: '2026-11-10T10:00:00', status: 'completed' }],
  })
  fireEvent.click(screen.getByRole('button', { name: 'Добавить ещё выписку' }))
  fireEvent.change(screen.getByLabelText('Выберите PDF-файл'), {
    target: { files: [new File(['%PDF'], 'new.pdf', { type: 'application/pdf' })] },
  })

  const statementSelect = await screen.findByLabelText('Выписка для анализа')
  await waitFor(() => expect(statementSelect).toHaveValue(''))
  expect(apiClient.list_transactions).toHaveBeenLastCalledWith(
    { page: 1, limit: 25, statement_id: undefined, statement_ids: ['statement-old', 'statement-new'], search: '', category: '' },
    expect.any(AbortSignal),
  )
  expect(await screen.findByText(/2 выписки вместе ·/)).toBeInTheDocument()
})


test('failed loading is visible and can be retried', async () => {
  vi.mocked(apiClient.get_dashboard_data)
    .mockRejectedValueOnce(new Error('Сервер недоступен'))
    .mockResolvedValue(dashboard)
  render(<Home />)

  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Сервер недоступен'))
  fireEvent.click(screen.getByRole('button', { name: 'Повторить' }))
  expect(await screen.findByText('Осталось после всех трат')).toBeInTheDocument()
})
