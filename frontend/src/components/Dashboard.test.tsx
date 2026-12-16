import { expect, test, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { Dashboard } from './Dashboard'
import type { AnalyticsResponse } from '../apiclient/data-contracts'

const data: AnalyticsResponse = {
  total_income: 80_000,
  total_expenses: 44_622.49,
  net_balance: 35_377.51,
  savings_rate: 44.2,
  category_breakdown: [
    { category: 'ЖКХ', amount: 6_800, percentage: 15.2 },
    { category: 'Супермаркеты', amount: 18_565.68, percentage: 41.6 },
  ],
  daily_history: [
    { date: '2026-10-02', income: 0, expense: 2_583.13 },
    { date: '2026-10-05', income: 48_000, expense: 449 },
    { date: '2026-10-10', income: 0, expense: 7_155.03 },
    { date: '2026-10-30', income: 0, expense: 2_731.97 },
  ],
  daily_categories: [
    { date: '2026-10-02', category: 'Супермаркеты', amount: 2_583.13 },
    { date: '2026-10-05', category: 'Супермаркеты', amount: 449 },
    { date: '2026-10-10', category: 'ЖКХ', amount: 6_800 },
    { date: '2026-10-10', category: 'Супермаркеты', amount: 355.03 },
    { date: '2026-10-30', category: 'Супермаркеты', amount: 2_731.97 },
  ],
}


test('summary leads with the balance and explains the period', () => {
  render(<Dashboard data={data} />)

  expect(screen.getByText('Осталось после всех трат')).toBeInTheDocument()
  expect(screen.getByTestId('balance')).toHaveTextContent(/35\s377,51\s₽/)
  expect(screen.getByText('Пришло')).toBeInTheDocument()
  expect(screen.getByText('Потрачено')).toBeInTheDocument()
  expect(screen.getByText('44,2%')).toBeInTheDocument()
  expect(screen.getByText(/^1\s539\s₽ в день$/)).toBeInTheDocument()
})


test('transfers between own accounts are shown apart from income and expenses', () => {
  const { rerender } = render(<Dashboard data={data} />)
  expect(screen.queryByTestId('internal-transfers')).not.toBeInTheDocument()

  rerender(<Dashboard data={{ ...data, internal_transfers_out: 28_750, internal_transfers_in: 0 }} />)
  const note = screen.getByTestId('internal-transfers')
  expect(note).toHaveTextContent(/не входят ни в доходы, ни в расходы/)
  expect(note).toHaveTextContent(/отправлено 28\s750\s₽/)
  expect(note).not.toHaveTextContent('получено')
})


test('categories are sorted from largest to smallest', () => {
  render(<Dashboard data={data} />)

  const rows = within(screen.getByRole('list', { name: 'Расходы по категориям' })).getAllByRole('button')
  expect(rows[0]).toHaveTextContent('Супермаркеты')
  expect(rows[0]).toHaveTextContent('41,6%')
  expect(rows[1]).toHaveTextContent('ЖКХ')
})


test('category is selected from the list and cleared by a second click', () => {
  const onSelect = vi.fn()
  const { rerender } = render(<Dashboard data={data} onSelect={onSelect} />)
  const row = () => within(screen.getByRole('list', { name: 'Расходы по категориям' })).getByRole('button', { name: /ЖКХ/ })

  fireEvent.click(row())
  expect(onSelect).toHaveBeenLastCalledWith('ЖКХ')

  rerender(<Dashboard data={data} selected="ЖКХ" onSelect={onSelect} />)
  expect(row()).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByText('15,2% расходов')).toBeInTheDocument()

  fireEvent.click(row())
  expect(onSelect).toHaveBeenLastCalledWith(undefined)
})


test('chart covers every day of the period and follows the selected category', () => {
  const { rerender } = render(<Dashboard data={data} />)
  const table = () => screen.getByRole('table', { name: 'Траты по периодам' })

  expect(screen.getByRole('heading', { name: 'Траты по дням' })).toBeInTheDocument()
  expect(screen.getByText(/^Самый дорогой день: 10\sоктября/)).toHaveTextContent(/7\s155\s₽, из них 6\s800\s₽ на ЖКХ$/)
  expect(within(table()).getAllByRole('row')).toHaveLength(29)
  expect(within(table()).getByRole('row', { name: /10\sоктября/ })).toHaveTextContent(/7\s155\s₽/)

  rerender(<Dashboard data={data} selected="ЖКХ" />)
  expect(within(table()).getByRole('row', { name: /10\sоктября/ })).toHaveTextContent(/6\s800\s₽/)
})


test('calendar marks spending and income by day', () => {
  const { rerender } = render(<Dashboard data={data} />)
  fireEvent.click(screen.getByRole('button', { name: 'Календарь' }))

  expect(screen.getByText('Октябрь 2026')).toBeInTheDocument()
  expect(screen.getByLabelText(/^5\sоктября, пришло 48\s000\s₽, потрачено 449\s₽/)).toBeInTheDocument()
  expect(screen.getByLabelText(/^10\sоктября, потрачено 7\s155\s₽, ЖКХ 6\s800\s₽/)).toBeInTheDocument()
  expect(screen.getByLabelText(/^3\sоктября$/)).toHaveClass('empty')

  rerender(<Dashboard data={data} selected="ЖКХ" />)
  expect(screen.getByLabelText(/^10\sоктября, потрачено 6\s800\s₽$/)).toBeInTheDocument()
  expect(screen.getByLabelText(/^5\sоктября$/)).toHaveClass('empty')
})


test('calendar opens the month with most operations and shows one month at a time', () => {
  const history = [...data.daily_history, { date: '2026-11-03', income: 0, expense: 500 }]
  render(<Dashboard data={{ ...data, daily_history: history }} />)
  fireEvent.click(screen.getByRole('button', { name: 'Календарь' }))

  expect(screen.getByText('Октябрь 2026')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Предыдущий месяц' })).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: 'Следующий месяц' }))
  expect(screen.getByText('Ноябрь 2026')).toBeInTheDocument()
})


test('deficit is shown as a shortfall', () => {
  render(<Dashboard data={{ ...data, total_income: 10_000, net_balance: -5_000, savings_rate: -50 }} />)

  expect(screen.getByText('Не хватило за период')).toBeInTheDocument()
  expect(screen.getByTestId('balance')).toHaveClass('negative')
  expect(screen.getByTestId('balance')).toHaveTextContent(/^−5\s000,00\s₽$/)
})
