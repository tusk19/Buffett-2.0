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
  render(<TransactionTable transactions={transactions} total={3} pageSize={25} onShowMore={() => {}} />)

  const groups = screen.getAllByRole('group')
  expect(groups).toHaveLength(2)
  expect(groups[0]).toHaveAccessibleName('Пятница, 30 октября')
  expect(within(groups[0]).getByText('Операция 1')).toBeInTheDocument()
  expect(within(groups[0]).getByText('17:30')).toBeInTheDocument()
  expect(within(groups[1]).getByText(/\+32\s000,00\s₽/)).toHaveClass('plus')
  expect(screen.queryByRole('button', { name: /Показать ещё/ })).not.toBeInTheDocument()
})


test('day totals come from the whole statement when provided', () => {
  const dayTotals = new Map([['2026-10-30', -2731.97], ['2026-10-20', 31661.75]])
  render(<TransactionTable transactions={transactions} total={3} pageSize={25} onShowMore={() => {}} dayTotals={dayTotals} />)

  expect(screen.getByText(/−2\s731,97\s₽/)).toBeInTheDocument()
  expect(screen.getByText(/\+31\s661,75\s₽/)).toBeInTheDocument()
})


test('more operations are requested until all are shown', () => {
  const onShowMore = vi.fn()
  const { rerender } = render(<TransactionTable transactions={transactions} total={120} pageSize={25} onShowMore={onShowMore} />)

  expect(screen.getByText(`${transactions.length} из 120`)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Показать ещё 25' }))
  expect(onShowMore).toHaveBeenCalledOnce()

  rerender(<TransactionTable transactions={transactions} total={transactions.length} pageSize={25} onShowMore={onShowMore} />)
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
})


test('transaction list explains the empty result', () => {
  render(<TransactionTable transactions={[]} total={0} pageSize={25} onShowMore={() => {}} />)
  expect(screen.getByText('Операций нет.')).toBeInTheDocument()
})
