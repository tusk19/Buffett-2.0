import { useEffect, useState } from 'react'
import { apiClient } from '../apiclient/apiClient'
import type { MacroIndicators as MacroData } from '../apiclient/data-contracts'
import { formatFullDate, formatMonthYear, formatPercent, realRate } from '../lib/format'

export function MacroIndicators() {
  const [data, setData] = useState<MacroData | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setFailed(false)
    apiClient.get_macro_indicators(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setData(result)
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    return () => controller.abort()
  }, [attempt])

  if (failed) {
    return (
      <p role="status" className="notice quiet">
        Сайт Банка России не отвечает. Ставку и инфляцию покажем, когда он заработает.{' '}
        <button type="button" className="link-button" onClick={() => setAttempt((value) => value + 1)}>Повторить</button>
      </p>
    )
  }

  if (!data) return <p className="muted" role="status">Загружаем ставку и инфляцию…</p>

  return (
    <div className="macro" role="group" aria-label="Показатели Банка России">
      <h3>Ставка и инфляция</h3>
      <dl>
        <div>
          <dt>Ключевая ставка ЦБ</dt>
          <dd>{formatPercent(data.key_rate)}</dd>
          <dd className="summary-note">на {formatFullDate(data.key_rate_date)}</dd>
        </div>
        <div>
          <dt>Инфляция</dt>
          <dd>{formatPercent(data.inflation)}</dd>
          <dd className="summary-note">за {formatMonthYear(data.inflation_period)}, цель {formatPercent(data.inflation_target)}</dd>
        </div>
        <div>
          <dt>Реальная ставка</dt>
          <dd>{formatPercent(realRate(data.key_rate, data.inflation))}</dd>
          <dd className="summary-note">(1 + {formatPercent(data.key_rate)}) / (1 + {formatPercent(data.inflation)}) − 1</dd>
        </div>
      </dl>
      <p className="summary-note">
        {data.is_stale && <>Сайт ЦБ недоступен, показаны последние значения. </>}
        Источник:{' '}
        {data.source_urls.map((url, index) => (
          <span key={url}>
            {index > 0 && ', '}
            <a href={url} target="_blank" rel="noreferrer">{index === 0 ? 'ключевая ставка' : 'инфляция'}</a>
          </span>
        ))}
      </p>
    </div>
  )
}
