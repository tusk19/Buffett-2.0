import { useRef, useState } from 'react'
import type { CSSProperties, PointerEvent } from 'react'
import type { Bucket, BucketUnit } from '../lib/buckets'
import { axisTicks } from '../lib/buckets'
import { categoryStyle } from '../lib/categories'
import { formatRoundMoney } from '../lib/format'
import { PeriodReadout, PeriodTooltip } from './PeriodDetails'
import type { Period } from './PeriodDetails'

/** Доля высоты графика, ниже которой часть столбца рисуется вплотную к соседней: зазор был бы толще неё. */
const THIN_SHARE = 0.02
const UNIT_DAYS: Record<BucketUnit, number> = { day: 1, week: 7, month: 365.25 / 12 }
const UNIT_NAMES: Record<BucketUnit, string> = { day: 'в день', week: 'в неделю', month: 'в месяц' }
const PEAK_NAMES: Record<BucketUnit, string> = { day: 'Самый дорогой день', week: 'Самая дорогая неделя', month: 'Самый дорогой месяц' }
const PICKED_NAMES: Record<BucketUnit, string> = { day: 'Выбранный день', week: 'Выбранная неделя', month: 'Выбранный месяц' }

const axisNumber = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 })

/** Первая буква строчная, но «ЖКХ» остаётся как есть. */
function lowerFirst(text: string): string {
  return /^[А-ЯЁ]{2}/.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1)
}

/** Формат один на всю ось: либо полные числа, либо тысячи. */
function axisLabel(value: number, top: number): string {
  return top >= 100_000 && value > 0 ? `${axisNumber.format(value / 1000)} тыс.` : axisNumber.format(value)
}

interface Props {
  buckets: Bucket[]
  unit: BucketUnit
  /** Дней в периоде: среднее считается по ним, потому что крайние недели и месяцы бывают неполными. */
  days: number
  /** Категории от крупной к мелкой: в этом порядке они лежат в столбце снизу вверх. */
  categories: string[]
  selected?: string
}

export function SpendingChart({ buckets, unit, days, categories, selected }: Props) {
  const [active, setActive] = useState<number>()
  const isClosing = useRef(false)

  const shown = selected ? [selected] : categories
  const totals = buckets.map((bucket) => shown.reduce((sum, name) => sum + (bucket.parts.get(name) ?? 0), 0))
  const max = Math.max(...totals, 0)
  const average = (totals.reduce((sum, value) => sum + value, 0) / Math.max(days, 1)) * UNIT_DAYS[unit]
  const hasAverage = buckets.length > 2 && average > 0
  const ticks = axisTicks(Math.max(max, hasAverage ? average : 0))
  const top = ticks[ticks.length - 1] || 1
  // На узком экране подписи прореживаются: даты недель длиннее чисел месяца.
  const labelStep = Math.ceil(buckets.length / (unit === 'week' ? 4 : 8))
  const peak = totals.indexOf(max)

  const periodAt = (index: number): Period => ({
    title: buckets[index].title,
    parts: shown
      .map((name) => ({ name, amount: buckets[index].parts.get(name) ?? 0 }))
      .filter((part) => part.amount > 0)
      .sort((a, b) => b.amount - a.amount),
    total: totals[index],
    income: selected ? 0 : buckets[index].income,
  })
  const peakParts = max > 0 ? periodAt(peak).parts : []
  const center = active === undefined ? 0 : ((active + 0.5) / buckets.length) * 100

  const indexAt = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const index = Math.floor(((event.clientX - box.left) / box.width) * buckets.length)
    return Math.min(Math.max(index, 0), buckets.length - 1)
  }

  const labelClass = (index: number) => {
    if (index === active) return ''
    const isNear = active !== undefined && Math.abs(index - active) < labelStep
    return index % labelStep === 0 && !isNear ? '' : 'minor'
  }

  return (
    <div className="chart">
      {max > 0 && (
        <p className="chart-insight">
          {PEAK_NAMES[unit]}: {lowerFirst(buckets[peak].title)}, <b>{formatRoundMoney(max)}</b>
          {!selected && (peakParts.length > 1
            ? <>, из них <b>{formatRoundMoney(peakParts[0].amount)}</b> на {lowerFirst(peakParts[0].name)}</>
            : <>, всё на {lowerFirst(peakParts[0].name)}</>)}
        </p>
      )}
      {max > 0 && (
        <PeriodReadout
          caption={active === undefined ? PEAK_NAMES[unit] : PICKED_NAMES[unit]}
          period={periodAt(active ?? peak)}
          short={Boolean(selected)}
        />
      )}

      <div
        className="chart-plot"
        aria-hidden="true"
        onPointerDown={(event) => {
          const index = indexAt(event)
          // Повторное касание того же столбца возвращает к самому дорогому дню.
          isClosing.current = event.pointerType !== 'mouse' && index === active
          setActive(isClosing.current ? undefined : index)
        }}
        onPointerMove={(event) => { if (!isClosing.current) setActive(indexAt(event)) }}
        onPointerUp={() => { isClosing.current = false }}
        onPointerCancel={() => { isClosing.current = false }}
        onPointerLeave={(event) => { if (event.pointerType === 'mouse') setActive(undefined) }}
      >
        {ticks.map((tick) => (
          <div key={tick} className="chart-grid" style={{ bottom: `${(tick / top) * 100}%` }}><span className="num">{axisLabel(tick, top)}</span></div>
        ))}

        <div className={`chart-columns ${buckets.length <= 14 ? 'wide' : ''}`}>
          {buckets.map((item, index) => (
            <div key={item.key} className={`chart-slot ${active === index ? 'active' : ''}`}>
              <div className="chart-column" style={{ height: `${(totals[index] / top) * 100}%` }}>
                {shown.filter((name) => item.parts.get(name)).map((name, part, names) => {
                  const amount = item.parts.get(name) ?? 0
                  const next = item.parts.get(names[part + 1]) ?? 0
                  const isCut = amount / top > THIN_SHARE && next / top > THIN_SHARE
                  return <i key={name} className={isCut ? 'cut' : ''} style={{ height: `${(amount / totals[index]) * 100}%`, background: categoryStyle(name).color }} />
                })}
              </div>
              <span className={`chart-label num ${labelClass(index)}`}>{item.label}</span>
            </div>
          ))}
        </div>

        {hasAverage && <div className="chart-average" style={{ bottom: `${(average / top) * 100}%` }} />}

        {active !== undefined && (
          <PeriodTooltip period={periodAt(active)} side={center > 50 ? 'before' : 'after'} style={{ '--x': `${center}%` } as CSSProperties} />
        )}
      </div>

      {hasAverage && (
        <p className="chart-legend"><i aria-hidden="true" />В среднем {formatRoundMoney(average)} {UNIT_NAMES[unit]}</p>
      )}

      {/* Обёртка нужна: сама таблица не сжимается и растягивает узкий экран. */}
      <div className="sr-only">
        <table>
          <caption>Траты по периодам</caption>
          <tbody>
            {buckets.map((item, index) => <tr key={item.key}><th scope="row">{item.title}</th><td>{formatRoundMoney(totals[index])}</td></tr>)}
          </tbody>
        </table>
      </div>
    </div>
  )
}
