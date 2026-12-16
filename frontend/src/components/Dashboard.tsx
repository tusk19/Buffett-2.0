import type { AnalyticsResponse } from '../apiclient/data-contracts'
import { daysBetween } from '../lib/buckets'
import { parseDay } from '../lib/format'
import { Categories } from './Categories'
import { Summary } from './Summary'
import { Timeline } from './Timeline'

interface Props {
  data: AnalyticsResponse
  /** Выбранная категория подсвечивается в кольце, на графике и в списке операций. */
  selected?: string
  onSelect?: (category: string | undefined) => void
}

export function Dashboard({ data, selected, onSelect = () => {} }: Props) {
  const history = data.daily_history
  const days = history.length ? daysBetween(parseDay(history[0].date), parseDay(history[history.length - 1].date)) : 1
  const visible = data.category_breakdown.some((item) => item.category === selected) ? selected : undefined

  return (
    <>
      <Summary data={data} />
      <Categories categories={data.category_breakdown} total={data.total_expenses} perDay={data.total_expenses / days} selected={visible} onSelect={onSelect} />
      <Timeline data={data} selected={visible} onSelect={onSelect} />
    </>
  )
}
