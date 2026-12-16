import { useEffect, useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { apiClient } from '../apiclient/apiClient'
import type { InsightsResponse, Tip } from '../apiclient/data-contracts'
import { categoryInText } from '../lib/categories'
import { CategoryIcon } from './CategoryIcon'
import { MacroIndicators } from './MacroIndicators'

interface Props {
  statementId?: string
  statementIds?: string[]
  hasTransactions: boolean
  dataVersion: number
}

/** На телефоне расчёт свёрнут у всех советов, кроме первого: так список помещается в два экрана. */
function TipRow({ tip, isFirst }: { tip: Tip; isFirst: boolean }) {
  const [open, setOpen] = useState(isFirst)
  const calcId = useId()
  const isLoss = tip.kind === 'deficit' || tip.kind === 'inflation'
  const category = categoryInText(tip.title)
  return (
    <article className="tip">
      <div className="tip-figure">
        <p className={isLoss ? 'negative' : ''}>{tip.figure}</p>
        <small>{tip.figure_label}</small>
      </div>
      <div className="tip-text">
        <h3>{category && <CategoryIcon category={category} />}{tip.title}</h3>
        <p>{tip.text}</p>
      </div>
      <button type="button" className="calc-toggle" aria-expanded={open} aria-controls={calcId} onClick={() => setOpen((value) => !value)}>
        Как посчитали<ChevronDown size={18} aria-hidden="true" />
      </button>
      <div id={calcId} className={`calc ${open ? 'open' : ''}`} role="group" aria-label="Как посчитано">
        <p>{tip.formula}</p>
        <p>{tip.calculation}</p>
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
    setError('')
    if (!hasTransactions) {
      setInsights(null)
      return
    }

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
        setInsights(null)
        setError(reason instanceof Error ? reason.message : 'Не удалось посчитать советы')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [statementId, statementIds, hasTransactions, dataVersion, attempt])

  return (
    <section className="panel" aria-labelledby="advisor-title">
      <div className="panel-head">
        <h2 id="advisor-title">Советы</h2>
        <p className="muted desktop-only">У каждого совета есть формула и расчёт</p>
      </div>

      {loading && <p className="sr-only" role="status">Считаем советы…</p>}
      {loading && !insights && <div className="tips-loading" aria-hidden="true"><i /><i /><i /></div>}
      {error && (
        <p role="alert" className="notice error">
          {error}{' '}
          <button type="button" className="link-button" onClick={() => setAttempt((value) => value + 1)}>Повторить</button>
        </p>
      )}
      {insights && (
        <div className="tips" role="group" aria-label="Список советов" aria-busy={loading}>
          {insights.tips.map((tip, index) => <TipRow key={tip.kind + tip.title} tip={tip} isFirst={index === 0} />)}
        </div>
      )}
      <MacroIndicators />
    </section>
  )
}
