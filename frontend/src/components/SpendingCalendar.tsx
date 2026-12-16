import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { DailyCategoryEntry, DailyHistoryEntry } from '../apiclient/data-contracts'
import { categoryStyle } from '../lib/categories'
import { capitalize, formatRoundMoney, parseDay } from '../lib/format'
import { PeriodReadout, PeriodTooltip } from './PeriodDetails'
import type { Period } from './PeriodDetails'

/** Доля цвета в фоне дня по ступеням, %: от дешёвых дней к дорогим. */
const TONES = [12, 20, 31, 46]
const NEUTRAL = '#5a6fb0'
/** Части меньше этой доли дня в полоске не видны и превращаются в крошки. */
const MIN_BAR_SHARE = 0.06
const WEEKDAYS = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс']

const wholeNumber = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 })

interface Month {
  year: number
  month: number
}

function monthsBetween(first: Date, last: Date): Month[] {
  const months: Month[] = []
  for (let date = new Date(first.getFullYear(), first.getMonth(), 1); date <= last; date = new Date(date.getFullYear(), date.getMonth() + 1, 1)) {
    months.push({ year: date.getFullYear(), month: date.getMonth() })
  }
  return months
}

function monthKey({ year, month }: Month): string {
  return `${year}-${String(month + 1).padStart(2, '0')}`
}

function shortNumber(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} млн`
  return value >= 100_000 ? `${wholeNumber.format(value / 1000)} тыс.` : wholeNumber.format(value)
}

/** В ячейке на телефоне помещается четыре цифры: дальше «35 т», расшифровка стоит под календарём. */
function tinyNumber(value: number): string {
  if (value >= 1_000_000) return `${wholeNumber.format(value / 1_000_000)} м`
  return value >= 10_000 ? `${wholeNumber.format(value / 1000)} т` : wholeNumber.format(value)
}

function dayLabel(period: Period): string {
  return [
    period.title,
    period.income > 0 ? `пришло ${formatRoundMoney(period.income)}` : '',
    period.total > 0 ? `потрачено ${formatRoundMoney(period.total)}` : '',
    period.parts.length > 1 ? period.parts.map((part) => `${part.name} ${formatRoundMoney(part.amount)}`).join(', ') : '',
  ].filter(Boolean).join(', ')
}

interface Props {
  history: DailyHistoryEntry[]
  categories: DailyCategoryEntry[]
  selected?: string
}

export function SpendingCalendar({ history, categories, selected }: Props) {
  const [index, setIndex] = useState<number>()
  const [active, setActive] = useState<string>()

  const days = new Map<string, Period>()
  for (const entry of history) {
    const title = parseDay(entry.date).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }).replace(' ', ' ')
    days.set(entry.date.slice(0, 10), { title, parts: [], total: selected ? 0 : entry.expense, income: selected ? 0 : entry.income })
  }
  for (const entry of categories) {
    const day = days.get(entry.date.slice(0, 10))
    if (!day || (selected && entry.category !== selected)) continue
    day.parts.push({ name: entry.category, amount: entry.amount })
    if (selected) day.total += entry.amount
  }
  for (const day of days.values()) day.parts.sort((a, b) => b.amount - a.amount)
  const max = Math.max(0, ...[...days.values()].map((day) => day.total))

  // Период может задеть соседний месяц одним днём, поэтому открывается месяц, где операций больше всего.
  const months = monthsBetween(parseDay(history[0].date), parseDay(history[history.length - 1].date))
  const filled = months.map((month) => history.filter((entry) => entry.date.startsWith(monthKey(month)) && (entry.expense > 0 || entry.income > 0)).length)
  const current = index ?? filled.lastIndexOf(Math.max(...filled))
  const { year, month } = months[current]
  const prefix = monthKey(months[current])
  const leadingBlanks = (new Date(year, month, 1).getDay() + 6) % 7
  const monthDays = [...days].filter(([key]) => key.startsWith(prefix))
  const peak = monthDays.reduce<[string, Period] | undefined>((best, item) => (item[1].total > (best?.[1].total ?? 0) ? item : best), undefined)
  const picked = active === undefined ? undefined : days.get(active)
  const color = selected ? categoryStyle(selected).color : NEUTRAL

  const openMonth = (value: number) => {
    setIndex(value)
    setActive(undefined)
  }

  return (
    <>
      <div className="month-head">
        <p className="month-name" aria-live="polite">
          {capitalize(new Date(year, month, 1).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }).replace(' г.', ''))}
        </p>
        {months.length > 1 && (
          <div>
            <button type="button" className="button soft square" aria-label="Предыдущий месяц" disabled={current === 0} onClick={() => openMonth(current - 1)}><ChevronLeft size={20} aria-hidden="true" /></button>
            <button type="button" className="button soft square" aria-label="Следующий месяц" disabled={current === months.length - 1} onClick={() => openMonth(current + 1)}><ChevronRight size={20} aria-hidden="true" /></button>
          </div>
        )}
      </div>

      {(picked ?? peak) && (
        <PeriodReadout caption={picked ? 'Выбранный день' : 'Самый дорогой день месяца'} period={picked ?? peak![1]} short={Boolean(selected)} />
      )}

      <div className="calendar" onPointerLeave={(event) => { if (event.pointerType === 'mouse') setActive(undefined) }}>
        {WEEKDAYS.map((weekday) => <div key={weekday} className="weekday">{weekday}</div>)}
        {Array.from({ length: leadingBlanks }, (_, blank) => <div key={`blank-${blank}`} />)}
        {Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, position) => {
          const number = position + 1
          const key = `${prefix}-${String(number).padStart(2, '0')}`
          const day = days.get(key)
          const isFilled = day !== undefined && (day.total > 0 || day.income > 0)
          const level = day && day.total > 0 ? Math.min(TONES.length - 1, Math.floor((day.total / max) * TONES.length)) : 0
          const name = new Date(year, month, number).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }).replace(' ', ' ')
          const column = (leadingBlanks + position) % 7

          return (
            <div
              key={key}
              className={`day ${isFilled ? '' : 'empty'} ${level >= 2 ? 'deep' : ''} ${key === active ? 'active' : ''}`}
              style={day && day.total > 0 ? { background: `color-mix(in srgb, ${color} ${TONES[level]}%, white)` } : undefined}
              role="img"
              aria-label={day ? dayLabel(day) : name}
              onPointerEnter={(event) => { if (event.pointerType === 'mouse') setActive(isFilled ? key : undefined) }}
              onPointerUp={(event) => { if (event.pointerType !== 'mouse') setActive(isFilled && key !== active ? key : undefined) }}
            >
              <span className="day-top">
                <span className="day-number">{number}</span>
                {day && day.income > 0 && <span className="day-income num">+<span>{shortNumber(day.income)}</span></span>}
              </span>
              {day && day.total > 0 && (
                <>
                  <span className="day-spent num">
                    <span className="desktop-only">{shortNumber(day.total)}</span>
                    <span className="phone-only">{tinyNumber(day.total)}</span>
                  </span>
                  {!selected && (
                    <span className="day-bar">
                      {day.parts.filter((part) => part.amount / day.total >= MIN_BAR_SHARE).map((part) => (
                        <i key={part.name} style={{ flexGrow: part.amount, background: categoryStyle(part.name).color }} />
                      ))}
                    </span>
                  )}
                </>
              )}
              {key === active && day && <PeriodTooltip period={day} side={column > 3 ? 'before' : 'after'} />}
            </div>
          )
        })}
      </div>

      <p className="calendar-note">
        Чем темнее день, тем больше потрачено.
        {!selected && ' Полоска показывает, на что.'}
        <span className="phone-only">
          {!selected && monthDays.some(([, day]) => day.income > 0) && ' Плюсом отмечены дни с доходом.'}
          {monthDays.some(([, day]) => day.total >= 10_000) && ' «35 т» значит 35 тысяч.'}
        </span>
      </p>
    </>
  )
}
