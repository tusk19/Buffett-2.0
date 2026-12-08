import type { AnalyticsResponse } from '../apiclient/data-contracts'
import { formatPercent, formatRoundMoney, pluralize, splitKopecks } from '../lib/format'

const SAVINGS_TARGET = 20

interface Props {
  data: AnalyticsResponse
  meta: string
  onAddStatement?: () => void
}

function periodDays(data: AnalyticsResponse): number {
  const dates = data.daily_history.map((entry) => entry.date)
  if (dates.length === 0) return 1
  const first = new Date(dates[0]).getTime()
  const last = new Date(dates[dates.length - 1]).getTime()
  return Math.round((last - first) / 86_400_000) + 1
}

export function Summary({ data, meta, onAddStatement }: Props) {
  const isDeficit = data.net_balance < 0
  const { rubles, kopecks } = splitKopecks(data.net_balance)
  const incomeDays = data.daily_history.filter((entry) => entry.income > 0).length
  const perDay = data.total_expenses / periodDays(data)
  const savingsWidth = Math.min(Math.max(data.savings_rate, 0), 100)
  const movedOut = data.internal_transfers_out ?? 0
  const movedIn = data.internal_transfers_in ?? 0

  return (
    <>
      <div className="statement-head">
        <div className="statement-source">
          <p className="statement-meta">{meta}</p>
          {onAddStatement && (
            <button type="button" className="statement-add" onClick={onAddStatement} aria-label="Добавить ещё выписку">
              + Добавить ещё выписку
            </button>
          )}
        </div>
        <p className="balance-label">{isDeficit ? 'Не хватило за период' : 'Осталось после всех трат'}</p>
        <p className={`balance ${isDeficit ? 'negative' : ''}`} data-testid="balance">
          {rubles}<span className="kopecks">{kopecks}</span>
        </p>
      </div>

      <div className="ledger">
        <div>
          <div className="ledger-label">Пришло</div>
          <div className="ledger-value num">{formatRoundMoney(data.total_income)}</div>
          <div className="ledger-note">
            {incomeDays} {pluralize(incomeDays, 'день', 'дня', 'дней')} с поступлениями
          </div>
        </div>
        <div>
          <div className="ledger-label">Потрачено</div>
          <div className="ledger-value num">{formatRoundMoney(data.total_expenses)}</div>
          <div className="ledger-note">в среднем {formatRoundMoney(perDay)} в день</div>
        </div>
        <div>
          <div className="ledger-label">Отложено от дохода</div>
          <div className="ledger-value num">{formatPercent(data.savings_rate, 1)}</div>
          <div className="rate-track" aria-hidden="true">
            <div className="rate-fill" style={{ width: `${savingsWidth}%` }} />
            <div className="rate-mark" style={{ left: `${SAVINGS_TARGET}%` }} />
          </div>
          <div className="ledger-note">синяя отметка — ориентир {SAVINGS_TARGET}%</div>
        </div>
      </div>

      {(movedOut > 0 || movedIn > 0) && (
        <p className="internal-transfers" data-testid="internal-transfers">
          Переводы между своими счетами не входят ни в доходы, ни в расходы:{' '}
          {movedOut > 0 && <>отправлено <span className="num">{formatRoundMoney(movedOut)}</span></>}
          {movedOut > 0 && movedIn > 0 && ', '}
          {movedIn > 0 && <>получено <span className="num">{formatRoundMoney(movedIn)}</span></>}
        </p>
      )}
    </>
  )
}
