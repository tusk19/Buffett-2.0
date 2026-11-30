import { useEffect, useState } from 'react'
import { apiClient } from '../apiclient/apiClient'
import type { MacroIndicators as MacroData } from '../apiclient/data-contracts'
import { formatPercent, realRate } from '../lib/format'

export function MacroIndicators() {
  const [data, setData] = useState<MacroData | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setError('')
    apiClient.get_macro_indicators(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setData(result)
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return
        setError(reason instanceof Error ? reason.message : 'Не удалось получить показатели')
      })
    return () => controller.abort()
  }, [attempt])

  if (error) {
    return (
      <p role="alert" className="macro">
        Показатели Банка России недоступны: {error}{' '}
        <button type="button" className="link-button" onClick={() => setAttempt((value) => value + 1)}>Повторить</button>
      </p>
    )
  }

  if (!data) return <p className="macro" role="status">Загружаем ставки Банка России…</p>

  return (
    <div className="macro" aria-label="Показатели Банка России">
      <span>Ключевая ставка ЦБ <b>{formatPercent(data.key_rate)}</b> на {data.key_rate_date}</span>
      <span>Инфляция <b>{formatPercent(data.inflation)}</b> за {data.inflation_period}, цель {formatPercent(data.inflation_target)}</span>
      <span>Реальная ставка <b>{formatPercent(realRate(data.key_rate, data.inflation))}</b></span>
      {data.is_stale && <span>сайт ЦБ недоступен — показаны последние значения</span>}
      <span>
        источник:{' '}
        {data.source_urls.map((url, index) => (
          <span key={url}>
            {index > 0 && ', '}
            <a href={url} target="_blank" rel="noreferrer">{index === 0 ? 'ключевая ставка' : 'инфляция'}</a>
          </span>
        ))}
      </span>
    </div>
  )
}
