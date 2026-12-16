const moneyFormatter = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const roundMoneyFormatter = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  maximumFractionDigits: 0,
})

export function formatMoney(value: number): string {
  return moneyFormatter.format(value)
}

export function formatRoundMoney(value: number): string {
  return roundMoneyFormatter.format(value)
}

export function formatSignedMoney(value: number): string {
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  return sign + formatMoney(Math.abs(value))
}

export function splitKopecks(value: number): { rubles: string; kopecks: string } {
  const sign = value < 0 ? '−' : ''
  const [rubles, kopecks] = formatMoney(Math.abs(value)).split(',')
  return { rubles: sign + rubles, kopecks: ',' + kopecks }
}

const MONTHS_GENITIVE = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']

export function parseDay(value: string): Date {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function formatPeriod(first: string, last: string): string {
  const start = parseDay(first)
  const end = parseDay(last)
  const endText = `${end.getDate()}\u00a0${MONTHS_GENITIVE[end.getMonth()]} ${end.getFullYear()}`
  const sameYear = start.getFullYear() === end.getFullYear()
  const sameMonth = sameYear && start.getMonth() === end.getMonth()
  if (sameMonth && start.getDate() === end.getDate()) return endText
  if (sameMonth) return `${start.getDate()}–${endText}`
  if (sameYear) return `${start.getDate()}\u00a0${MONTHS_GENITIVE[start.getMonth()]} – ${endText}`
  return `${start.getDate()}\u00a0${MONTHS_GENITIVE[start.getMonth()]} ${start.getFullYear()} – ${endText}`
}

export function formatDayHeading(value: string): string {
  return capitalize(parseDay(value).toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }))
}

/** «10.2026» от Банка России → «октябрь 2026». */
export function formatMonthYear(value: string): string {
  const match = /^(\d{1,2})\.(\d{4})$/.exec(value)
  if (!match) return value
  return new Date(Number(match[2]), Number(match[1]) - 1, 1).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }).replace(' г.', '')
}

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function pluralize(count: number, one: string, few: string, many: string): string {
  const lastTwo = count % 100
  const last = count % 10
  if (lastTwo >= 11 && lastTwo <= 14) return many
  if (last === 1) return one
  if (last >= 2 && last <= 4) return few
  return many
}

export function formatPercent(value: number, fractionDigits = 2): string {
  return `${value.toLocaleString('ru-RU', { maximumFractionDigits: fractionDigits }).replace('-', '−')}%`
}

/** Доля в списке: всегда один знак, чтобы «8,0%» стояло ровно с «8,6%». */
export function formatShare(value: number): string {
  return value >= 100 ? '100%' : `${value.toLocaleString('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
}

/** «16.12.2026» от Банка России → «16 декабря 2026». */
export function formatFullDate(value: string): string {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value)
  return match ? formatPeriod(`${match[3]}-${match[2]}-${match[1]}`, `${match[3]}-${match[2]}-${match[1]}`) : value
}

export function realRate(nominalPercent: number, inflationPercent: number): number {
  return ((1 + nominalPercent / 100) / (1 + inflationPercent / 100) - 1) * 100
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} КБ`
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} МБ`
}

export function validateStatementFile(file: File): string | null {
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    return 'Выберите файл в формате PDF'
  }
  if (file.size > 10 * 1024 * 1024) {
    return 'Файл больше 10 МБ. Скачайте выписку за меньший период.'
  }
  return null
}

const SHORT_WORDS = new Set(['И', 'В', 'НА', 'С', 'У', 'К', 'ПО', 'ОТ', 'ДЛЯ', 'ИЗ', 'ЗА', 'ДО'])

/**
 * Банки печатают названия заглавными: «ВКУСНО И ТОЧКА» → «Вкусно и Точка», «OZON.RU» → «Ozon.ru».
 * Короткие сокращения (МТС, СБП, GO) остаются как есть.
 */
export function readableName(text: string): string {
  const onlyCapitals = !/[a-zа-яё]/.test(text)
  const name = text.replace(/[A-Za-zА-Яа-яЁё]+/g, (word, position: number) => {
    if (word !== word.toUpperCase()) return word
    if (/^(RU|COM|NET|ORG)$/.test(word) && text[position - 1] === '.') return word.toLowerCase()
    if (onlyCapitals && position > 0 && SHORT_WORDS.has(word) && text[position + word.length] !== '.') return word.toLowerCase()
    return word.length > 3 ? word.charAt(0) + word.slice(1).toLowerCase() : word
  })
  return capitalize(name)
}
