import type { DailyHistoryEntry } from '../apiclient/data-contracts'
import { parseDay } from '../lib/format'

const HEAT = ['#ffffff', '#e9ecf9', '#c3cdf3', '#8095e6', '#3c5ad6', '#1d3fcf']
const FIRST_DARK_LEVEL = 4
const WEEKDAYS = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс']

const wholeNumber = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 })

interface Month {
  year: number
  month: number
}

function monthsBetween(first: Date, last: Date): Month[] {
  const months: Month[] = []
  let year = first.getFullYear()
  let month = first.getMonth()
  while (year < last.getFullYear() || (year === last.getFullYear() && month <= last.getMonth())) {
    months.push({ year, month })
    month += 1
    if (month === 12) {
      month = 0
      year += 1
    }
  }
  return months
}

function dayKey(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function heatLevel(spent: number, maxSpent: number): number {
  if (spent <= 0 || maxSpent <= 0) return 0
  return Math.max(1, Math.ceil((spent / maxSpent) * (HEAT.length - 1)))
}

function MonthGrid({ year, month, byDay, maxSpent, showName }: Month & { byDay: Map<string, DailyHistoryEntry>; maxSpent: number; showName: boolean }) {
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const leadingBlanks = (new Date(year, month, 1).getDay() + 6) % 7
  const name = new Date(year, month, 1).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }).replace(' г.', '')

  return (
    <div className="month">
      {showName && <p className="month-name">{name}</p>}
      <div className="calendar">
        {WEEKDAYS.map((weekday) => <div key={weekday} className="weekday">{weekday}</div>)}
        {Array.from({ length: leadingBlanks }, (_, index) => <div key={`blank-${index}`} className="day blank" />)}
        {Array.from({ length: daysInMonth }, (_, index) => {
          const day = index + 1
          const entry = byDay.get(dayKey(year, month, day))
          const spent = entry?.expense ?? 0
          const income = entry?.income ?? 0
          const level = heatLevel(spent, maxSpent)
          const label = [`${day} число`, income ? `пришло ${wholeNumber.format(income)} ₽` : '', spent ? `потрачено ${wholeNumber.format(spent)} ₽` : '']
            .filter(Boolean)
            .join(', ')

          return (
            <div key={day} className={`day ${level >= FIRST_DARK_LEVEL ? 'dark' : ''}`} style={{ background: HEAT[level] }} aria-label={label}>
              <span className="day-number">{day}</span>
              <div>
                {income > 0 && <div className="day-income num">+{wholeNumber.format(income)}</div>}
                {spent > 0 && <div className="day-spent num">{wholeNumber.format(spent)}</div>}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function SpendingCalendar({ history }: { history: DailyHistoryEntry[] }) {
  if (history.length === 0) return null

  const byDay = new Map(history.map((entry) => [entry.date.slice(0, 10), entry]))
  const maxSpent = Math.max(...history.map((entry) => entry.expense))
  const months = monthsBetween(parseDay(history[0].date), parseDay(history[history.length - 1].date))
  const largestIncome = Math.max(...history.map((entry) => entry.income))

  return (
    <section className="section" aria-labelledby="calendar-title">
      <div className="section-title">
        <h2 id="calendar-title">Когда</h2>
        <p>чем темнее день, тем больше потрачено</p>
      </div>
      {months.map((item) => (
        <MonthGrid key={`${item.year}-${item.month}`} {...item} byDay={byDay} maxSpent={maxSpent} showName />
      ))}
      <div className="legend" aria-hidden="true">
        <span>меньше</span>
        <span className="legend-scale">{HEAT.map((color) => <i key={color} style={{ background: color }} />)}</span>
        <span>больше</span>
        {largestIncome > 0 && <span className="legend-income">+{wholeNumber.format(largestIncome)} — поступление</span>}
      </div>
    </section>
  )
}
