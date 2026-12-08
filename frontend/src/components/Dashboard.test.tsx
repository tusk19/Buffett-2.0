import { expect, test } from 'vitest'
import { render, screen } from '@testing-library/react'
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
}


test('summary leads with the balance and explains the period', () => {
  render(<Dashboard data={data} meta="ВТБ · demo-vtb.pdf" />)

  expect(screen.getByText('ВТБ · demo-vtb.pdf')).toBeInTheDocument()
  expect(screen.getByText('Осталось после всех трат')).toBeInTheDocument()
  expect(screen.getByTestId('balance')).toHaveTextContent(/35\s377,51\s₽/)
  expect(screen.getByText('Пришло')).toBeInTheDocument()
  expect(screen.getByText('Потрачено')).toBeInTheDocument()
  expect(screen.getByText('44,2%')).toBeInTheDocument()
  expect(screen.getByText('1 день с поступлениями')).toBeInTheDocument()
  expect(screen.getByText(/в среднем 1\s539\s₽ в день/)).toBeInTheDocument()
})


test('transfers between own accounts are shown apart from income and expenses', () => {
  const { rerender } = render(<Dashboard data={data} meta="" />)
  expect(screen.queryByTestId('internal-transfers')).not.toBeInTheDocument()

  rerender(<Dashboard data={{ ...data, internal_transfers_out: 28_750, internal_transfers_in: 0 }} meta="" />)
  const note = screen.getByTestId('internal-transfers')
  expect(note).toHaveTextContent(/не входят ни в доходы, ни в расходы/)
  expect(note).toHaveTextContent(/отправлено 28\s750\s₽/)
  expect(note).not.toHaveTextContent('получено')
})


test('categories are sorted from largest to smallest', () => {
  render(<Dashboard data={data} meta="" />)

  const rows = screen.getAllByRole('row')
  expect(rows[0]).toHaveTextContent('Супермаркеты')
  expect(rows[0]).toHaveTextContent('41,6%')
  expect(rows[1]).toHaveTextContent('ЖКХ')
})


test('calendar marks spending and income by day', () => {
  render(<Dashboard data={data} meta="" />)

  expect(screen.getByText('октябрь 2026')).toBeInTheDocument()
  expect(screen.getByLabelText(/^5 число, пришло 48\s000 ₽, потрачено 449 ₽$/)).toBeInTheDocument()
  expect(screen.getByLabelText(/^10 число, потрачено 7\s155 ₽$/)).toHaveClass('dark')
  expect(screen.getByLabelText('3 число')).not.toHaveClass('dark')
})


test('deficit is shown as a shortfall', () => {
  render(<Dashboard data={{ ...data, total_income: 10_000, net_balance: -5_000, savings_rate: -50 }} meta="" />)

  expect(screen.getByText('Не хватило за период')).toBeInTheDocument()
  expect(screen.getByTestId('balance')).toHaveClass('negative')
  expect(screen.getByTestId('balance')).toHaveTextContent(/^−5\s000,00\s₽$/)
})
