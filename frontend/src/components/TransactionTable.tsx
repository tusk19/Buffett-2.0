import type { Transaction } from '../apiclient/data-contracts'
import { formatDayHeading, formatSignedMoney, readableName } from '../lib/format'
import { CategoryIcon } from './CategoryIcon'

interface Props {
  transactions: Transaction[]
  total: number
  pageSize: number
  /** Порция загружается: повторный клик пропустил бы операции. */
  busy?: boolean
  onShowMore: () => void
  /** Есть поиск или категория: из пустого списка можно вернуться ко всем операциям. */
  onReset?: () => void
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

export function TransactionTable({ transactions, total, pageSize, busy, onShowMore, onReset, dayTotals }: Props) {
  const left = total - transactions.length

  if (!transactions.length) {
    if (!onReset) return <p className="empty-text">{busy ? 'Загружаем операции…' : 'Операций нет.'}</p>
    return (
      <div className="ops-empty">
        <p>Ничего не нашли</p>
        <button type="button" className="button soft" onClick={onReset}>Показать все операции</button>
      </div>
    )
  }

  return (
    <div>
      {groupByDay(transactions).map(({ day, items }) => {
        const dayTotal = dayTotals?.get(day)
        return (
          <div key={day} role="group" aria-label={formatDayHeading(day)}>
            <div className="ops-day">
              <span>{formatDayHeading(day)}</span>
              {dayTotal !== undefined && <span className="ops-day-total num">{formatSignedMoney(dayTotal)}</span>}
            </div>
            {items.map((transaction) => (
              <div key={transaction.id} className="op">
                <CategoryIcon category={transaction.category} />
                <span className="op-description" title={transaction.description || undefined}>{transaction.description ? readableName(transaction.description) : 'Описание не указано банком'}</span>
                <span className="op-category">{transaction.category || 'Без категории'}</span>
                <span className={`op-amount num ${transaction.amount > 0 ? 'plus' : ''}`}>
                  <span className="sr-only">Сумма: </span>{formatSignedMoney(transaction.amount)}
                </span>
                <span className="op-time num">{transaction.transaction_date.slice(11, 16)}</span>
              </div>
            ))}
          </div>
        )
      })}

      {left > 0 && (
        <div className="pager">
          <button type="button" className="button soft" disabled={busy} onClick={onShowMore}>Показать ещё {Math.min(pageSize, left)}</button>
          <span>{transactions.length} из {total}</span>
        </div>
      )}
    </div>
  )
}
