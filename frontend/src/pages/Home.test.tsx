import { beforeEach, expect, test, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import Home from './Home'
import { apiClient } from '../apiclient/apiClient'
import { fileFingerprint } from '../lib/session'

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

vi.mock('../lib/session', async (importOriginal) => ({
  ...await importOriginal<typeof import('../lib/session')>(),
  fileFingerprint: vi.fn(),
}))

beforeEach(() => {
  vi.clearAllMocks()
  window.history.replaceState(null, '', '/')
  vi.mocked(fileFingerprint).mockResolvedValue(undefined)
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

  expect(await screen.findByRole('heading', { level: 1, name: /^2–30\sоктября 2026$/ })).toBeInTheDocument()
  expect(await screen.findByText('old.pdf,')).toBeInTheDocument()
  expect(screen.getAllByText('2 операции')).not.toHaveLength(0)
  expect(screen.getByText('Осталось после всех трат')).toBeInTheDocument()
  expect(await screen.findByText('Пятерочка')).toBeInTheDocument()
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
  await screen.findByText('Пятерочка')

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

  fireEvent.click(screen.getByRole('button', { name: 'Добавить выписку' }))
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
    'Все выписки вместе', 'Сбербанк, current-1.pdf', 'Сбербанк, current-2.pdf',
  ])
})


test('statement header button opens upload for another bank', async () => {
  render(<Home />)
  await screen.findByText('Пятерочка')

  const addButton = screen.getByRole('button', { name: 'Добавить выписку' })
  expect(document.querySelector('.report-head')).toContainElement(addButton)
  fireEvent.click(addButton)

  expect(screen.getByLabelText('Выберите PDF-файл')).toBeInTheDocument()
})


test('home button returns to upload screen without deleting statements', async () => {
  render(<Home />)
  await screen.findByText('Пятерочка')

  fireEvent.click(screen.getByRole('button', { name: 'На главную' }))

  expect(await screen.findByRole('heading', { name: 'Куда ушли деньги за месяц' })).toBeInTheDocument()
  expect(screen.getByLabelText('Выберите PDF-файл')).toBeInTheDocument()
  expect(apiClient.delete_session_data).not.toHaveBeenCalled()

  fireEvent.click(screen.getByRole('button', { name: 'К отчёту' }))
  expect(await screen.findByText('Пятерочка')).toBeInTheDocument()
})


test('browser back and forward move between home and report without leaving the app', async () => {
  render(<Home />)
  await screen.findByText('Пятерочка')

  fireEvent.click(screen.getByRole('button', { name: 'На главную' }))
  expect(await screen.findByRole('heading', { name: 'Куда ушли деньги за месяц' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'К отчёту' }))
  expect(await screen.findByText('Пятерочка')).toBeInTheDocument()

  window.history.back()
  expect(await screen.findByRole('heading', { name: 'Куда ушли деньги за месяц' })).toBeInTheDocument()
  expect(window.location.pathname).toBe('/')

  window.history.forward()
  expect(await screen.findByText('Пятерочка')).toBeInTheDocument()
})


test('search and category filter are sent to the server', async () => {
  render(<Home />)
  await screen.findByText('Пятерочка')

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
  await screen.findByText('Пятерочка')

  vi.mocked(apiClient.list_statements).mockResolvedValue({
    statements: [oldStatement, { id: 'statement-new', filename: 'new.pdf', uploaded_at: '2026-11-10T10:00:00', status: 'completed' }],
  })
  fireEvent.click(screen.getByRole('button', { name: 'Добавить выписку' }))
  fireEvent.change(screen.getByLabelText('Выберите PDF-файл'), {
    target: { files: [new File(['%PDF'], 'new.pdf', { type: 'application/pdf' })] },
  })

  const statementSelect = await screen.findByLabelText('Выписка для анализа')
  await waitFor(() => expect(statementSelect).toHaveValue(''))
  expect(apiClient.list_transactions).toHaveBeenLastCalledWith(
    { page: 1, limit: 25, statement_id: undefined, statement_ids: ['statement-old', 'statement-new'], search: '', category: '' },
    expect.any(AbortSignal),
  )
  expect(await screen.findByText('2 выписки вместе,')).toBeInTheDocument()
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


test('next portion of operations is added below the loaded ones', async () => {
  const second = { ...operations.transactions[0], id: 'op-2', description: 'МЕТРО' }
  vi.mocked(apiClient.list_transactions).mockImplementation(async (params) => (
    params?.page === 2 ? { ...operations, transactions: [second], page: 2 } : operations
  ))
  render(<Home />)
  await screen.findByText('Пятерочка')

  fireEvent.click(screen.getByRole('button', { name: 'Показать ещё 1' }))
  expect(await screen.findByText('Метро')).toBeInTheDocument()
})


test('data is deleted only after confirmation', async () => {
  HTMLDialogElement.prototype.showModal = function showModal() { this.open = true }
  HTMLDialogElement.prototype.close = function close() { this.open = false }
  vi.mocked(apiClient.delete_session_data).mockResolvedValue({ deleted_statements: 1, message: 'Данные удалены' })
  render(<Home />)
  await screen.findByText('Пятерочка')

  fireEvent.click(screen.getByRole('button', { name: 'Удалить данные' }))
  const dialog = screen.getByRole('dialog', { name: 'Удалить все данные?' })
  expect(apiClient.delete_session_data).not.toHaveBeenCalled()

  fireEvent.click(within(dialog).getByRole('button', { name: 'Удалить' }))
  expect(await screen.findByText('Удалили 1 выписку и все операции')).toBeInTheDocument()
})


test('category picked in the chart filters the operations', async () => {
  render(<Home />)
  await screen.findByText('Пятерочка')

  fireEvent.click(within(screen.getByRole('list', { name: 'Расходы по категориям' })).getByRole('button', { name: /Супермаркеты/ }))
  await waitFor(() => expect(apiClient.list_transactions).toHaveBeenLastCalledWith(
    expect.objectContaining({ category: 'Супермаркеты', page: 1 }), expect.anything(),
  ))
  expect(screen.getAllByRole('link', { name: 'Показать операции' })[0]).toHaveAttribute('href', '#transactions-title')
})


test('failed portion can be requested again and keeps the loaded operations', async () => {
  const second = { ...operations.transactions[0], id: 'op-2', description: 'МЕТРО' }
  let failures = 1
  vi.mocked(apiClient.list_transactions).mockImplementation(async (params) => {
    if (params?.page !== 2) return operations
    if (failures-- > 0) throw new Error('Нет связи')
    return { ...operations, transactions: [second], page: 2 }
  })
  render(<Home />)
  await screen.findByText('Пятерочка')

  fireEvent.click(screen.getByRole('button', { name: 'Показать ещё 1' }))
  expect(await screen.findByText('Нет связи')).toBeInTheDocument()
  expect(screen.getByText('Пятерочка')).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Показать ещё 1' }))
  expect(await screen.findByText('Метро')).toBeInTheDocument()
})


test('upload card stays until the report arrives', async () => {
  let showReport = () => {}
  vi.mocked(apiClient.list_statements).mockResolvedValueOnce({ statements: [] })
  vi.mocked(apiClient.upload_statement).mockResolvedValue({
    statement_id: oldStatement.id, filename: oldStatement.filename, bank: 'ВТБ', transaction_count: 1, message: '',
  })
  render(<Home />)
  const input = await screen.findByLabelText('Выберите PDF-файл')

  vi.mocked(apiClient.list_statements).mockImplementation(() => new Promise((resolve) => {
    showReport = () => resolve({ statements: [oldStatement] })
  }))
  fireEvent.change(input, { target: { files: [new File(['%PDF'], 'october.pdf', { type: 'application/pdf' })] } })

  await waitFor(() => expect(apiClient.get_dashboard_data).toHaveBeenCalledTimes(2))
  expect(screen.getByRole('status')).toHaveTextContent('Читаем выписку')

  showReport()
  expect(await screen.findByRole('heading', { level: 1, name: /октября 2026/ })).toHaveFocus()
  expect(screen.queryByText(/Читаем выписку/)).not.toBeInTheDocument()
})


test('open report is kept after a page refresh', async () => {
  const other = { ...oldStatement, id: 'statement-new', filename: 'new.pdf' }
  vi.mocked(apiClient.list_statements).mockResolvedValue({ statements: [oldStatement, other] })
  sessionStorage.setItem('buffett-report', JSON.stringify({ selectedId: 'statement-new', analysisIds: ['statement-new'], banks: { 'statement-new': 'ВТБ' } }))
  render(<Home />)

  expect(await screen.findByText('new.pdf,')).toBeInTheDocument()
  expect(screen.getByText('ВТБ,')).toBeInTheDocument()
  expect(apiClient.get_dashboard_data).toHaveBeenCalledWith({ statement_id: 'statement-new' }, expect.anything())
})


test('saved report that no longer exists falls back to available statements', async () => {
  sessionStorage.setItem('buffett-report', JSON.stringify({ selectedId: 'gone', analysisIds: ['gone'] }))
  render(<Home />)

  expect(await screen.findByText('old.pdf,')).toBeInTheDocument()
  expect(apiClient.get_dashboard_data).toHaveBeenLastCalledWith({ statement_id: undefined }, expect.anything())
})


test('the same file is not counted twice', async () => {
  vi.mocked(fileFingerprint).mockResolvedValue('same-file')
  sessionStorage.setItem('buffett-report', JSON.stringify({ files: { 'same-file': 'statement-old' } }))
  render(<Home />)
  await screen.findByText('Пятерочка')

  fireEvent.click(screen.getByRole('button', { name: 'Добавить выписку' }))
  fireEvent.change(screen.getByLabelText('Выберите PDF-файл'), {
    target: { files: [new File(['%PDF'], 'old (1).pdf', { type: 'application/pdf' })] },
  })

  expect(await screen.findByRole('alert')).toHaveTextContent('Эта выписка уже в отчёте')
  expect(apiClient.upload_statement).not.toHaveBeenCalled()
})


test('without a saved report the latest statement is opened, not the sum of all uploads', async () => {
  const latest = { ...oldStatement, id: 'statement-new', filename: 'new.pdf', uploaded_at: '2026-12-01T10:00:00' }
  vi.mocked(apiClient.list_statements).mockResolvedValue({ statements: [oldStatement, latest] })
  render(<Home />)

  expect(await screen.findByText('new.pdf,')).toBeInTheDocument()
  expect(apiClient.get_dashboard_data).toHaveBeenLastCalledWith({ statement_id: 'statement-new' }, expect.anything())
})


test('empty search can be reset to all operations', async () => {
  render(<Home />)
  await screen.findByText('Пятерочка')
  vi.mocked(apiClient.list_transactions).mockResolvedValueOnce({ transactions: [], total: 0, page: 1, limit: 25, categories: [] })
  fireEvent.change(screen.getByLabelText('Поиск по операциям'), { target: { value: 'нет такого' } })

  fireEvent.click(await screen.findByRole('button', { name: 'Показать все операции' }))
  expect(await screen.findByText('Пятерочка')).toBeInTheDocument()
  expect(screen.getByLabelText('Поиск по операциям')).toHaveValue('')
})


test('old upload error is cleared when the uploader is opened again', async () => {
  vi.mocked(apiClient.upload_statement).mockRejectedValueOnce(new Error('Это не PDF'))
  render(<Home />)
  await screen.findByText('Пятерочка')
  fireEvent.click(screen.getByRole('button', { name: 'Добавить выписку' }))
  fireEvent.change(screen.getByLabelText('Выберите PDF-файл'), {
    target: { files: [new File(['%PDF'], 'bad.pdf', { type: 'application/pdf' })] },
  })
  expect(await screen.findByRole('alert')).toHaveTextContent('Это не PDF')

  fireEvent.click(screen.getByRole('button', { name: 'Скрыть загрузку' }))
  fireEvent.click(screen.getByRole('button', { name: 'Добавить выписку' }))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})
