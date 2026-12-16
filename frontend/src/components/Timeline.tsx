import { useEffect, useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import type { AnalyticsResponse } from '../apiclient/data-contracts'
import { buildBuckets } from '../lib/buckets'
import type { BucketUnit } from '../lib/buckets'
import { categoryStyle } from '../lib/categories'
import { SpendingCalendar } from './SpendingCalendar'
import { SpendingChart } from './SpendingChart'

const TITLES: Record<BucketUnit, string> = { day: 'Траты по дням', week: 'Траты по неделям', month: 'Траты по месяцам' }

interface Props {
  data: AnalyticsResponse
  selected?: string
  onSelect: (category: string | undefined) => void
}

export function Timeline({ data, selected, onSelect }: Props) {
  const [view, setView] = useState<'chart' | 'calendar'>('chart')
  const daily = useMemo(() => data.daily_categories ?? [], [data])
  const { unit, days, buckets } = useMemo(() => buildBuckets(data.daily_history, daily), [data, daily])
  const categories = useMemo(
    () => [...data.category_breakdown].sort((a, b) => b.amount - a.amount).map((item) => item.category),
    [data],
  )

  // На телефоне лента шире экрана: выбранная категория должна быть видна вместе с крестиком.
  const chips = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const chip = chips.current?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (chips.current && chip) chips.current.scrollLeft = chip.offsetLeft - 20
  }, [selected])

  if (data.daily_history.length === 0 || categories.length === 0) return null

  return (
    <section className="panel" aria-labelledby="timeline-title">
      <div className="panel-head">
        <h2 id="timeline-title">{view === 'chart' ? TITLES[unit] : TITLES.day}</h2>
        <div className="segmented" role="group" aria-label="Вид графика">
          <button type="button" aria-pressed={view === 'chart'} onClick={() => setView('chart')}>График</button>
          <button type="button" aria-pressed={view === 'calendar'} onClick={() => setView('calendar')}>Календарь</button>
        </div>
      </div>

      <div ref={chips} className="chips" role="group" aria-label="Категория на графике">
        {categories.map((name) => (
          <button key={name} type="button" className="chip" aria-pressed={name === selected} onClick={() => onSelect(name === selected ? undefined : name)}>
            <i style={{ background: categoryStyle(name).color }} aria-hidden="true" />
            {name}
            {name === selected && <X size={14} aria-hidden="true" />}
          </button>
        ))}
      </div>

      {view === 'chart'
        ? <SpendingChart buckets={buckets} unit={unit} days={days} categories={categories} selected={selected} />
        : <SpendingCalendar history={data.daily_history} categories={daily} selected={selected} />}
    </section>
  )
}
