import { expect, test } from 'vitest'
import { axisTicks, buildBuckets } from './buckets'
import { donutArcs } from './donut'


test('month of data is split by days including days without spending', () => {
  const { unit, buckets } = buildBuckets(
    [{ date: '2026-10-02', income: 0, expense: 300 }, { date: '2026-10-05', income: 50, expense: 100 }],
    [
      { date: '2026-10-02', category: 'ЖКХ', amount: 200 },
      { date: '2026-10-02', category: 'Транспорт', amount: 100 },
      { date: '2026-10-05', category: 'Транспорт', amount: 100 },
    ],
  )

  expect(unit).toBe('day')
  expect(buckets.map((bucket) => bucket.label)).toEqual(['2', '3', '4', '5'])
  expect(buckets[0].parts.get('ЖКХ')).toBe(200)
  expect(buckets[1].expense).toBe(0)
  expect(buckets[3]).toMatchObject({ income: 50, expense: 100 })
})


test('long periods are grouped by weeks and months', () => {
  const weeks = buildBuckets(
    [{ date: '2026-08-31', income: 0, expense: 10 }, { date: '2026-10-30', income: 0, expense: 20 }],
    [{ date: '2026-09-02', category: 'ЖКХ', amount: 10 }, { date: '2026-09-06', category: 'ЖКХ', amount: 5 }],
  )
  expect(weeks.unit).toBe('week')
  expect(weeks.buckets).toHaveLength(9)
  expect(weeks.buckets[0]).toMatchObject({ label: '31 авг', title: '31\u00a0августа – 6\u00a0сентября' })
  expect(weeks.buckets[0].parts.get('ЖКХ')).toBe(15)
  expect(weeks.buckets[8].title).toBe('26–30\u00a0октября')
  expect(weeks.days).toBe(61)

  const months = buildBuckets(
    [{ date: '2025-12-15', income: 0, expense: 10 }, { date: '2026-10-30', income: 0, expense: 20 }],
    [],
  )
  expect(months.unit).toBe('month')
  expect(months.buckets.map((bucket) => bucket.label)).toEqual(['дек', 'янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт'])
})


test('axis uses round numbers and covers the maximum', () => {
  expect(axisTicks(7_155)).toEqual([0, 2_000, 4_000, 6_000, 8_000])
  expect(axisTicks(8_000)).toEqual([0, 2_000, 4_000, 6_000, 8_000])
  expect(axisTicks(0)).toEqual([0])
})


test('donut keeps real shares and draws a full ring for one category', () => {
  const arcs = donutArcs([600, 399, 1])
  expect(arcs.map((arc) => arc.share)).toEqual([0.6, 0.399, 0.001])
  expect(arcs.every((arc) => !arc.path.includes('NaN'))).toBe(true)
  expect(donutArcs([500])).toHaveLength(1)
})
