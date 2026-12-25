import type { AnalyticsResponse, Transaction } from '../apiclient/data-contracts'
import { INTERNAL_TRANSFER, OTHER_OPERATIONS } from './categorize'
import { roundEven, sumMoney } from './money'

export const isInternalTransfer = (transaction: Transaction) => transaction.category === INTERNAL_TRANSFER

const incomeOf = (transactions: Transaction[]) => sumMoney(transactions.filter((item) => item.amount > 0).map((item) => item.amount))
const expensesOf = (transactions: Transaction[]) => sumMoney(transactions.filter((item) => item.amount < 0).map((item) => -item.amount))

export function groupBy<T>(items: T[], keyOf: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const key = keyOf(item)
    const group = groups.get(key)
    if (group) group.push(item)
    else groups.set(key, [item])
  }
  return groups
}

export function totals(transactions: Transaction[]) {
  const income = incomeOf(transactions)
  const expenses = expensesOf(transactions)
  const balance = sumMoney([income, -expenses])
  return { income, expenses, balance, savingsRate: income ? roundEven((balance / income) * 100, 1) : 0 }
}

/** Расходы по категориям в порядке появления операций. */
export function categoryTotals(transactions: Transaction[]): [string, number][] {
  const spent = transactions.filter((item) => item.amount < 0)
  return [...groupBy(spent, (item) => item.category || OTHER_OPERATIONS)].map(([category, items]) => [category, expensesOf(items)])
}

export function buildDashboard(all: Transaction[]): AnalyticsResponse {
  const internal = all.filter(isInternalTransfer)
  const transactions = all.filter((item) => !isInternalTransfer(item))
  const { income, expenses, balance, savingsRate } = totals(transactions)
  const days = [...groupBy(transactions, (item) => item.transaction_date.slice(0, 10))].sort(([a], [b]) => (a < b ? -1 : 1))

  return {
    total_income: income,
    total_expenses: expenses,
    net_balance: balance,
    savings_rate: savingsRate,
    category_breakdown: categoryTotals(transactions).map(([category, amount]) => ({
      category,
      amount,
      percentage: roundEven((amount / expenses) * 100, 1),
    })),
    daily_history: days.map(([date, items]) => ({ date, income: incomeOf(items), expense: expensesOf(items) })),
    daily_categories: days.flatMap(([date, items]) => categoryTotals(items)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([category, amount]) => ({ date, category, amount }))),
    internal_transfers_out: expensesOf(internal),
    internal_transfers_in: incomeOf(internal),
  }
}
