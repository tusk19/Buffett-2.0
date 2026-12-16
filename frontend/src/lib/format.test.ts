import { expect, test } from 'vitest'
import { formatFileSize, formatMoney, formatPeriod, formatSignedMoney, pluralize, readableName, splitKopecks, validateStatementFile } from './format'


test('formats statement period in Russian', () => {
  expect(formatPeriod('2026-10-02', '2026-10-30')).toBe('2–30\u00a0октября 2026')
  expect(formatPeriod('2026-09-28', '2026-10-30')).toBe('28\u00a0сентября – 30\u00a0октября 2026')
  expect(formatPeriod('2025-12-30', '2026-01-02')).toBe('30\u00a0декабря 2025 – 2\u00a0января 2026')
  expect(formatPeriod('2026-10-05', '2026-10-05')).toBe('5\u00a0октября 2026')
})


test('formats signed money and splits kopecks', () => {
  expect(formatSignedMoney(32000)).toMatch(/^\+32\s000,00\s₽$/)
  expect(formatSignedMoney(-62)).toMatch(/^−62,00\s₽$/)
  expect(splitKopecks(35377.51)).toEqual({ rubles: expect.stringMatching(/^35\s377$/), kopecks: expect.stringMatching(/^,51\s₽$/) })
  expect(splitKopecks(-500).rubles).toBe('−500')
})


test('chooses Russian plural forms', () => {
  expect(pluralize(1, 'операция', 'операции', 'операций')).toBe('операция')
  expect(pluralize(54, 'операция', 'операции', 'операций')).toBe('операции')
  expect(pluralize(11, 'операция', 'операции', 'операций')).toBe('операций')
  expect(pluralize(25, 'операция', 'операции', 'операций')).toBe('операций')
})


test('formats money in Russian roubles', () => {
  expect(formatMoney(12345.6)).toMatch(/12\s345,60\s₽/)
  expect(formatMoney(-1000)).toMatch(/-1\s000,00\s₽/)
})


test('validates PDF type and ten megabyte limit', () => {
  const valid = new File(['%PDF'], 'statement.pdf', { type: 'application/pdf' })
  const text = new File(['hello'], 'statement.txt', { type: 'text/plain' })
  const large = new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'large.pdf', { type: 'application/pdf' })

  expect(validateStatementFile(valid)).toBeNull()
  expect(validateStatementFile(text)).toContain('PDF')
  expect(validateStatementFile(large)).toContain('10 МБ')
})


test('formats file size in Russian units', () => {
  expect(formatFileSize(10 * 1024 * 1024)).toBe('10,0 МБ')
})


test('bank capitals become readable names', () => {
  expect(readableName('ПЯТЕРОЧКА 4512 Москва')).toBe('Пятерочка 4512 Москва')
  expect(readableName('ВКУСНО И ТОЧКА')).toBe('Вкусно и Точка')
  expect(readableName('OZON.RU')).toBe('Ozon.ru')
  expect(readableName('ЯНДЕКС GO')).toBe('Яндекс GO')
  expect(readableName('Перевод от Ивана С.')).toBe('Перевод от Ивана С.')
  expect(readableName('Аванс по ЗП ООО Ромашка')).toBe('Аванс по ЗП ООО Ромашка')
})
