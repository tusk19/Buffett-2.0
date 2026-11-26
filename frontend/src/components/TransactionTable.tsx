import type { Transaction } from '../apiclient/data-contracts'
import { formatDayHeading, formatSignedMoney } from '../lib/format'

interface Props {
  transactions: Transaction[]
  total: number
  page: number
  pageSize: number
  onPageChange: (page: number) => void
  dayTotals?: Map<string, number>
}

interface DayGroup {
  day: string
  items: Transaction[]
}

function groupByDay(transactions: Transaction[]): DayGroup[] {
  const groups: DayGroup[] = []
  for (const transaction of transactions) {
    const day = transaction.transaction_date.slice(0, 10)
    const last = groups[groups.length - 1]
    if (last && last.day === day) {
      last.items.push(transaction)
    } else {
      groups.push({ day, items: [transaction] })
    }
  }
  return groups
}

export function TransactionTable({ transactions, total, page, pageSize, onPageChange, dayTotals }: Props) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const start = total ? (page - 1) * pageSize + 1 : 0
  const end = Math.min(page * pageSize, total)

  if (!transactions.length) {
    return <p className="empty-text">Операций не найдено.</p>
  }

  return (
    <div>
      {groupByDay(transactions).map(({ day, items }) => {
        const dayTotal = dayTotals?.get(day)
        return (
          <div key={day} role="group" aria-label={formatDayHeading(day)}>
            <div className="ops-day">
              <span>{formatDayHeading(day)}</span>
              {dayTotal !== undefined && <span className="ops-day-total">{formatSignedMoney(dayTotal)}</span>}
            </div>
            {items.map((transaction) => (
              <div key={transaction.id} className="op">
                <span className="op-time num">{transaction.transaction_date.slice(11, 16)}</span>
                <span className="op-description">{transaction.description || 'Описание не указано банком'}</span>
                <span className="op-category">{transaction.category || 'Без категории'}</span>
                <span className={`op-amount num ${transaction.amount > 0 ? 'plus' : ''}`}>
                  <span className="sr-only">Сумма: </span>{formatSignedMoney(transaction.amount)}
                </span>
              </div>
            ))}
          </div>
        )
      })}

      {totalPages > 1 && (
        <nav aria-label="Страницы операций" className="pager">
          <span>{start}–{end} из {total}</span>
          <span className="pager-buttons">
            <button type="button" className="link-button" onClick={() => onPageChange(page - 1)} disabled={page <= 1}>← Назад</button>
            <span className="num muted">{page} / {totalPages}</span>
            <button type="button" className="link-button" onClick={() => onPageChange(page + 1)} disabled={page >= totalPages}>Вперёд →</button>
          </span>
        </nav>
      )}
    </div>
  )
}
