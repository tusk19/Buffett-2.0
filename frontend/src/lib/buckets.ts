import type { DailyCategoryEntry, DailyHistoryEntry } from '../apiclient/data-contracts'
import { capitalize, formatPeriod, parseDay } from './format'

export type BucketUnit = 'day' | 'week' | 'month'

export interface Bucket {
  key: string
  /** Подпись под столбцом. */
  label: string
  /** Заголовок подсказки. */
  title: string
  income: number
  expense: number
  parts: Map<string, number>
}

const MAX_DAYS = 45
const MAX_WEEKS_DAYS = 200

const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']

export function isoDay(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

export function daysBetween(first: Date, last: Date): number {
  return Math.round((last.getTime() - first.getTime()) / 86_400_000) + 1
}

export function bucketUnit(days: number): BucketUnit {
  if (days <= MAX_DAYS) return 'day'
  return days <= MAX_WEEKS_DAYS ? 'week' : 'month'
}

function startOf(date: Date, unit: BucketUnit): Date {
  if (unit === 'day') return date
  if (unit === 'week') return addDays(date, -((date.getDay() + 6) % 7))
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

function next(date: Date, unit: BucketUnit): Date {
  if (unit === 'day') return addDays(date, 1)
  if (unit === 'week') return addDays(date, 7)
  return new Date(date.getFullYear(), date.getMonth() + 1, 1)
}

/** Год стоит в заголовке отчёта. Повторять его у каждой недели нужно, только если выписка захватила два года. */
function withoutYear(title: string, first: Date, last: Date): string {
  return first.getFullYear() === last.getFullYear() ? title.replace(` ${last.getFullYear()}`, '') : title
}

/** Крайние недели обрезаются по периоду выписки: «1–6 сентября», а не «31 августа – 6 сентября». */
function labels(date: Date, unit: BucketUnit, first: Date, last: Date): { label: string; title: string } {
  const start = date < first ? first : date
  if (unit === 'day') {
    return {
      label: String(start.getDate()),
      title: start.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }).replace(' ', '\u00a0'),
    }
  }
  if (unit === 'week') {
    return {
      label: `${start.getDate()} ${MONTHS_SHORT[start.getMonth()]}`,
      title: withoutYear(formatPeriod(isoDay(start), isoDay(addDays(date, 6) > last ? last : addDays(date, 6))), first, last),
    }
  }
  return {
    label: MONTHS_SHORT[start.getMonth()],
    title: capitalize(start.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }).replace(' г.', '')),
  }
}

export function buildBuckets(history: DailyHistoryEntry[], categories: DailyCategoryEntry[]): { unit: BucketUnit; days: number; buckets: Bucket[] } {
  if (history.length === 0) return { unit: 'day', days: 0, buckets: [] }

  const first = parseDay(history[0].date)
  const last = parseDay(history[history.length - 1].date)
  const days = daysBetween(first, last)
  const unit = bucketUnit(days)

  const byKey = new Map<string, Bucket>()
  for (let date = startOf(first, unit); date <= last; date = next(date, unit)) {
    const key = isoDay(date)
    byKey.set(key, { key, ...labels(date, unit, first, last), income: 0, expense: 0, parts: new Map() })
  }

  for (const entry of history) {
    const bucket = byKey.get(isoDay(startOf(parseDay(entry.date), unit)))
    if (!bucket) continue
    bucket.income += entry.income
    bucket.expense += entry.expense
  }
  for (const entry of categories) {
    const bucket = byKey.get(isoDay(startOf(parseDay(entry.date), unit)))
    if (!bucket) continue
    bucket.parts.set(entry.category, (bucket.parts.get(entry.category) ?? 0) + entry.amount)
  }
  return { unit, days, buckets: [...byKey.values()] }
}

/** Круглые деления оси: 0, 2 000, 4 000… Последнее деление не ниже максимума. */
export function axisTicks(max: number, count = 4): number[] {
  if (max <= 0) return [0]
  const rough = max / count
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((value) => value >= rough) ?? 10 * power
  const ticks: number[] = []
  for (let value = 0; value < max + step; value += step) ticks.push(value)
  return ticks
}
