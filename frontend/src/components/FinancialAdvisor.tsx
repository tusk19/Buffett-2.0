import { useEffect, useState } from 'react'
import { apiClient } from '../apiclient/apiClient'
import type { InsightsResponse, Tip } from '../apiclient/data-contracts'
import { MacroIndicators } from './MacroIndicators'

interface Props {
  statementId?: string
  statementIds?: string[]
  hasTransactions: boolean
  dataVersion: number
}

function TipRow({ tip }: { tip: Tip }) {
  const isNegative = tip.figure.startsWith('−')
  return (
    <article className="tip">
      <div className={`tip-figure ${isNegative ? 'negative' : ''}`}>
        {tip.figure}
        <small>{tip.figure_label}</small>
      </div>
      <div>
        <h3>{tip.title}</h3>
        <p>{tip.text}</p>
        <div className="calc" aria-label="Как посчитано">
          <p>{tip.formula}</p>
          <p>{tip.calculation}</p>
        </div>
      </div>
    </article>
  )
}

export function FinancialAdvisor({ statementId, statementIds, hasTransactions, dataVersion }: Props) {
  const [insights, setInsights] = useState<InsightsResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    setInsights(null)
    setError('')
    if (!hasTransactions) return

    const controller = new AbortController()
    setLoading(true)
    const request = statementIds?.length
      ? apiClient.generate_insights(statementId, controller.signal, statementIds)
      : apiClient.generate_insights(statementId, controller.signal)
    request
      .then((result) => {
        if (!controller.signal.aborted) setInsights(result)
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return
        setError(reason instanceof Error ? reason.message : 'Не удалось посчитать советы')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [statementId, statementIds, hasTransactions, dataVersion, attempt])

  return (
    <section className="section" aria-labelledby="advisor-title">
      <div className="section-title">
        <h2 id="advisor-title">Что поправить</h2>
        <p>формула и расчёт под каждым советом</p>
      </div>

      {loading && <p className="loading-line" role="status">Считаем советы…</p>}
      {error && (
        <p role="alert" className="notice error">
          {error}{' '}
          <button type="button" className="link-button" onClick={() => setAttempt((value) => value + 1)}>Повторить</button>
        </p>
      )}
      {insights && (
        <div className="tips" aria-label="Советы">
          {insights.tips.map((tip) => <TipRow key={tip.kind + tip.title} tip={tip} />)}
        </div>
      )}
      <MacroIndicators />
    </section>
  )
}
