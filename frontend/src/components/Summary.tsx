import type { AnalyticsResponse } from '../apiclient/data-contracts'
import { formatPercent, formatRoundMoney, splitKopecks } from '../lib/format'

const SAVINGS_TARGET = 20

export function Summary({ data }: { data: AnalyticsResponse }) {
  const isDeficit = data.net_balance < 0
  const { rubles, kopecks } = splitKopecks(data.net_balance)
  const scale = Math.max(data.total_income, data.total_expenses, 1)
  const covered = Math.min(data.total_income, data.total_expenses)
  const spent = { label: 'Потрачено', value: data.total_expenses }
  const income = { label: 'Пришло', value: data.total_income }
  const movedOut = data.internal_transfers_out ?? 0
  const movedIn = data.internal_transfers_in ?? 0

  return (
    <section className="panel" aria-label="Итог за период">
      <div className="summary">
        <div>
          <p className="summary-label">{isDeficit ? 'Не хватило за период' : 'Осталось после всех трат'}</p>
          <p className={`balance ${isDeficit ? 'negative' : ''}`} data-testid="balance">
            {rubles}<span className="kopecks">{kopecks}</span>
          </p>
        </div>

        <div className="flow">
          <dl>
            {/* При перерасходе вся полоса показывает траты, её чёрная часть покрыта доходом: подписи стоят в том же порядке. */}
            {(isDeficit ? [income, spent] : [spent, income]).map(({ label, value }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd className="summary-value">{formatRoundMoney(value)}</dd>
              </div>
            ))}
          </dl>
          <div className="flow-track" aria-hidden="true">
            {covered > 0 && <i style={{ width: `${(covered / scale) * 100}%` }} />}
            {isDeficit && <i className="over" />}
          </div>
        </div>

        <div>
          <p className="summary-label">Норма сбережений</p>
          <p className="summary-value">{formatPercent(Math.max(data.savings_rate, 0), 1)}</p>
          <p className="summary-note">
            {data.total_income === 0 ? 'доходов не было' : isDeficit ? 'расходы больше доходов' : data.savings_rate >= SAVINGS_TARGET ? `больше ориентира в ${SAVINGS_TARGET}%` : `ориентир ${SAVINGS_TARGET}%`}
          </p>
        </div>
      </div>

      {(movedOut > 0 || movedIn > 0) && (
        <p className="summary-note transfers" data-testid="internal-transfers">
          Переводы между своими счетами не входят ни в доходы, ни в расходы:{' '}
          {movedOut > 0 && <>отправлено {formatRoundMoney(movedOut)}</>}
          {movedOut > 0 && movedIn > 0 && ', '}
          {movedIn > 0 && <>получено {formatRoundMoney(movedIn)}</>}
        </p>
      )}
    </section>
  )
}
