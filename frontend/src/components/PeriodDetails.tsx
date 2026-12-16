import type { CSSProperties } from 'react'
import { categoryStyle } from '../lib/categories'
import { formatRoundMoney } from '../lib/format'

const TOOLTIP_ROWS = 5
const READOUT_ROWS = 3

export interface Part {
  name: string
  amount: number
  color?: string
}

/** День, неделя или месяц: на что ушли деньги и сколько пришло. */
export interface Period {
  title: string
  parts: Part[]
  total: number
  income: number
}

/** Оставляет не больше limit строк: мелкие категории складываются в «Ещё 3». Одна лишняя строка показывается как есть. */
function foldRows(parts: Part[], limit: number): Part[] {
  const named = parts.map((part) => ({ ...part, color: categoryStyle(part.name).color }))
  if (named.length <= limit) return named
  const rest = named.slice(limit - 1)
  return [...named.slice(0, limit - 1), { name: `Ещё ${rest.length}`, amount: rest.reduce((sum, part) => sum + part.amount, 0) }]
}

function PartRow({ name, amount, color }: Part) {
  return <p><i style={{ background: color }} /><span>{name}</span><b className="num">{formatRoundMoney(amount)}</b></p>
}

/** Подсказка для мыши. Стоит сбоку от столбца или ячейки и не закрывает их. */
export function PeriodTooltip({ period, side, style }: { period: Period; side: 'before' | 'after'; style?: CSSProperties }) {
  const rows = foldRows(period.parts, TOOLTIP_ROWS)
  return (
    <div className={`chart-tooltip ${side}`} style={style} aria-hidden="true">
      <p className="chart-tooltip-title">{period.title}</p>
      {period.total === 0 && <p className="muted">Трат нет</p>}
      {rows.map((row) => <PartRow key={row.name} {...row} />)}
      {rows.length > 1 && <p className="chart-tooltip-total"><span>Всего</span><b className="num">{formatRoundMoney(period.total)}</b></p>}
      {period.income > 0 && <p className="chart-tooltip-income"><span>Пришло</span><b className="num">+{formatRoundMoney(period.income)}</b></p>}
    </div>
  )
}

/** То же самое для телефона: строки над графиком, палец их не закрывает. */
export function PeriodReadout({ caption, period, short }: { caption: string; period: Period; short: boolean }) {
  const rows = short ? [] : foldRows(period.parts, period.income > 0 ? READOUT_ROWS - 1 : READOUT_ROWS)
  return (
    <div className={`chart-readout ${short ? 'short' : ''}`} aria-hidden="true">
      <p className="muted">{caption}</p>
      <p className="chart-readout-title"><span>{period.title}</span><b className="num">{formatRoundMoney(period.total)}</b></p>
      {rows.map((row) => <PartRow key={row.name} {...row} />)}
      {period.total === 0 && <p className="muted">Трат нет</p>}
      {period.income > 0 && <p><i /><span>Пришло</span><b className="num">+{formatRoundMoney(period.income)}</b></p>}
    </div>
  )
}
