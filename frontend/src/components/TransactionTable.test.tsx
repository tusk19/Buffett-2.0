import { expect, test, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { TransactionTable } from './TransactionTable'
import type { Transaction } from '../apiclient/data-contracts'

function transaction(index: number, date: string, amount: number): Transaction {
  return {
    id: `transaction-${index}`,
    statement_id: 'statement-1',
    transaction_date: date,
    amount,
    category: amount > 0 ? 'Зарплата' : 'Супермаркеты',
    description: `Операция ${index}`,
    balance: null,
  }
}

const transactions: Transaction[] = [
  transaction(1, '2026-10-30T17:30:00', -1545.01),
  transaction(2, '2026-10-30T12:32:00', -62),
  transaction(3, '2026-10-20T09:00:00', 32000),
]


test('operations are grouped by day with signed amounts', () => {
  render(<TransactionTable transactions={transactions} total={3} page={1} pageSize={25} onPageChange={() => {}} />)

  const groups = screen.getAllByRole('group')
  expect(groups).toHaveLength(2)
  expect(groups[0]).toHaveAccessibleName('пятница, 30 октября')
  expect(within(groups[0]).getByText('Операция 1')).toBeInTheDocument()
  expect(within(groups[0]).getByText('17:30')).toBeInTheDocument()
  expect(within(groups[1]).getByText(/\+32\s000,00\s₽/)).toHaveClass('plus')
  expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
})


test('day totals come from the whole statement when provided', () => {
  const dayTotals = new Map([['2026-10-30', -2731.97], ['2026-10-20', 31661.75]])
  render(<TransactionTable transactions={transactions} total={3} page={1} pageSize={25} onPageChange={() => {}} dayTotals={dayTotals} />)

  expect(screen.getByText(/−2\s731,97\s₽/)).toBeInTheDocument()
  expect(screen.getByText(/\+31\s661,75\s₽/)).toBeInTheDocument()
})


test('server pagination moves between pages', () => {
  const onPageChange = vi.fn()
  render(<TransactionTable transactions={transactions} total={120} page={1} pageSize={25} onPageChange={onPageChange} />)

  expect(screen.getByText('1–25 из 120')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '← Назад' })).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: 'Вперёд →' }))
  expect(onPageChange).toHaveBeenCalledWith(2)
})


test('transaction list explains the empty result', () => {
  render(<TransactionTable transactions={[]} total={0} page={1} pageSize={25} onPageChange={() => {}} />)
  expect(screen.getByText('Операций не найдено.')).toBeInTheDocument()
})
