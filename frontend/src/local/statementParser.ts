import { categorize } from './categorize'

export interface ParsedOperation {
  /** Местное время из выписки: 2026-11-01T10:00:00. */
  transaction_date: string
  amount: number
  balance: number | null
  category: string
  description: string
}

const SBER = 'Сбербанк'
const TBANK = 'Т-Банк'
const VTB = 'ВТБ'
const UNKNOWN = 'Не определён'

const MONEY = '[+\\-−]?\\d[\\d\\s.]*,\\d{2}'

const SBER_ROW = /^(\d{2}\.\d{2}\.\d{4})\s+(\d{2}:\d{2})\s+(\d+)\s+(.*?)\s+([+-]?\d[\d\s.,]*[.,]\d{2})\s+([+-]?\d[\d\s.,]*[.,]\d{2})$/
const SBER_MODERN_ROW = /^(\d{2}\.\d{2}\.\d{4})\s+(\d{2}:\d{2})\s+(.*?)\s+([+-]?\d[\d\s]*,\d{2})\s+([+-]?\d[\d\s]*,\d{2})$/
const SBER_DETAIL_ROW = /^\d{2}\.\d{2}\.\d{4}\s+\d+\s+(.*)$/
const SBER_SERVICE_LINES = ['Дата формирования', 'ПАО Сбербанк', 'Страница']

const TBANK_DATE = /\d{2}\.\d{2}\.\d{2,4}/
const TBANK_TIME = /\d{2}:\d{2}/
const TBANK_MONEY = /[+-]?\s*\d[\d\s.]*,\d{2}/g
const TBANK_MODERN_ROW = /^(\d{2}\.\d{2}\.\d{2,4})(?:\s+(\d{2}:\d{2}))?\s+\d{2}\.\d{2}\.\d{2,4}\s+(.*)\s+([+-]?\s*\d[\d\s]*\.\d{2}\s*₽)\s+\4$/
const TBANK_SERVICE_LINES = ['Выписка по договору', 'Баланс на', 'Страница']

const VTB_ROW = new RegExp(
  '^(\\d{2}\\.\\d{2}\\.\\d{4})\\s+(\\d{2}:\\d{2})(?::\\d{2})?\\s+\\d{2}\\.\\d{2}\\.\\d{4}\\s+'
  + `(${MONEY})\\s+RUB\\s+(?:${MONEY}\\s+RUB\\s+)?(?:${MONEY}\\s+RUB\\s*)?(.*)$`,
)
const VTB_SERVICE_LINES = ['Банк ВТБ', 'Выписка по счёту', 'Выписка по счету', 'Страница', 'Дата операции']

const includesAny = (text: string, words: string[]) => words.some((word) => text.includes(word))

function parseMoney(raw: string): number {
  const value = Number(raw.replace(/[\s₽]/g, '').replace('−', '-').replace(',', '.'))
  if (Number.isNaN(value)) throw new Error(`Не удалось прочитать сумму «${raw}»`)
  return value
}

/** Сбер и Т-Банк ставят «+» только у поступлений: сумма без знака — это расход. */
function signedExpenseByDefault(raw: string): number {
  const clean = raw.replace(/[\s₽]/g, '')
  const value = parseMoney(clean.replace(/^[+\-−]/, ''))
  return clean.startsWith('+') ? value : -value
}

function isoDate(dateText: string, time = '00:00'): string {
  const [day, month, shortYear] = dateText.split(/[./]/)
  const year = shortYear.length === 2 ? `20${shortYear}` : shortYear
  const iso = `${year}-${month}-${day}T${time}:00`
  const parsed = new Date(`${iso}Z`)
  // Date молча превращает 31 февраля в 3 марта, поэтому дата сверяется с исходной.
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 19) !== iso) throw new Error(`Неверная дата «${dateText}»`)
  return iso
}

const HEADER_LINES = 40

// Названия банков ищутся только в шапке — до первой операции. Иначе операция
// «Банковский перевод. ПАО Сбербанк» в выписке Т-Банка выдаёт её за сбербанковскую.
const BANK_NAMES: [string, string[]][] = [
  [VTB, ['Банк ВТБ (ПАО)']],
  [SBER, ['ПАО Сбербанк']],
  [TBANK, ['T-BANK', 'T-Банк', 'Т-Банк', 'ТБанк', 'Тинькофф', 'TINKOFF']],
  ['Альфа-Банк', ['АЛЬФА-БАНК', 'Альфа-Банк', 'ALFA-BANK']],
  ['Газпромбанк', ['Газпромбанк', 'GAZPROMBANK']],
  ['Райффайзенбанк', ['Райффайзенбанк', 'Raiffeisenbank']],
  ['Озон Банк', ['Озон Банк', 'Ozon Банк', 'OZON Банк']],
  ['Яндекс Банк', ['Яндекс Банк', 'Яндекс Пэй']],
  ['Совкомбанк', ['Совкомбанк']],
  ['Почта Банк', ['Почта Банк']],
  ['Россельхозбанк', ['Россельхозбанк']],
  ['МТС Банк', ['МТС Банк', 'МТС-Банк']],
  ['ПСБ', ['Промсвязьбанк']],
  ['Росбанк', ['Росбанк']],
]
// Если названия банка в шапке нет, банк угадывается по устройству выписки.
const FORMAT_HINTS: [string, string[]][] = [
  [SBER, ['КАТЕГОРИЯ', 'Расшифровка операций']],
  [TBANK, ['Выписка по договору']],
]

export function detectBank(lines: string[]): string {
  const firstOperation = lines.findIndex((line) => parseGenericRow(line) !== null)
  const header = lines.slice(0, firstOperation === -1 ? HEADER_LINES : firstOperation).join('\n')
  return [...BANK_NAMES, ...FORMAT_HINTS].find(([, markers]) => includesAny(header, markers))?.[0] ?? UNKNOWN
}

function appendDescription(operation: ParsedOperation, line: string): void {
  operation.description = `${operation.description} ${line}`.trim()
}

function parseSberLines(lines: string[]): ParsedOperation[] {
  const operations: ParsedOperation[] = []
  let current: ParsedOperation | undefined
  let modern = false
  for (const line of lines) {
    const classic = SBER_ROW.exec(line)
    const match = classic ?? SBER_MODERN_ROW.exec(line)
    if (match) {
      modern = !classic
      const [category, amount, balance] = match.slice(-3)
      current = {
        transaction_date: isoDate(match[1], match[2]),
        amount: signedExpenseByDefault(amount),
        balance: parseMoney(balance.replace('+', '')),
        category: category.trim(),
        description: '',
      }
      operations.push(current)
    } else if (current && modern) {
      const detail = SBER_DETAIL_ROW.exec(line)
      if (detail) appendDescription(current, detail[1])
    } else if (current && !includesAny(line, SBER_SERVICE_LINES)) {
      appendDescription(current, line)
    }
  }
  return operations
}

function parseTbankLines(lines: string[]): ParsedOperation[] {
  const operations: ParsedOperation[] = []
  let current: ParsedOperation | undefined
  for (const line of lines) {
    const modern = TBANK_MODERN_ROW.exec(line)
    if (modern) {
      current = {
        transaction_date: isoDate(modern[1], modern[2]),
        amount: signedExpenseByDefault(modern[4]),
        balance: null,
        category: 'other',
        description: modern[3].trim(),
      }
      operations.push(current)
      continue
    }
    const date = TBANK_DATE.exec(line)
    const amounts = line.match(TBANK_MONEY) ?? []
    if (date && amounts.length >= 2) {
      current = {
        transaction_date: isoDate(date[0], TBANK_TIME.exec(line)?.[0]),
        amount: signedExpenseByDefault(amounts[amounts.length - 2]),
        balance: parseMoney(amounts[amounts.length - 1].replace('+', '')),
        category: 'other',
        description: '',
      }
      operations.push(current)
    } else if (current && !includesAny(line, TBANK_SERVICE_LINES)) {
      appendDescription(current, line)
    }
  }
  return operations
}

function parseVtbLines(lines: string[]): ParsedOperation[] {
  const operations: ParsedOperation[] = []
  let current: ParsedOperation | undefined
  for (const line of lines) {
    const match = VTB_ROW.exec(line)
    if (match) {
      current = {
        transaction_date: isoDate(match[1], match[2]),
        amount: parseMoney(match[3].replace('+', '')),
        balance: null,
        category: 'other',
        description: match[4].trim(),
      }
      operations.push(current)
    } else if (current && !includesAny(line, VTB_SERVICE_LINES)) {
      appendDescription(current, line)
    }
  }
  return operations
}

// Универсальный разбор для выписок незнакомого формата: строка операции начинается
// с даты, дальше описание и сумма с копейками; описание может продолжаться на следующих строках.
const DATE = '\\d{2}[./]\\d{2}[./](?:\\d{4}|\\d{2})(?!\\d)'
const GENERIC_ROW = new RegExp(
  `^(${DATE})(?:[,\\s]+(\\d{2}:\\d{2})(?::\\d{2})?)?(?:\\s+${DATE}(?:\\s+\\d{2}:\\d{2}(?::\\d{2})?)?)?\\s+(.+)$`,
)
const GENERIC_AMOUNT = /([+\-−–]\s?)?(\d{1,3}(?:\s\d{3})+[.,]\d{2}|\d+[.,]\d{2})(?![.,]?\d)(?:\s?(₽|RUB|RUR|руб\.?|р\.|USD|EUR|CNY|\$|€|¥))?/y
const BEFORE_AMOUNT_FORBIDDEN = /[\p{L}\p{N}_.,№#]/u
const RUBLES = new Set(['₽', 'RUB', 'RUR', 'руб', 'руб.', 'р.'])
const LEADING_CODE = /^\d{4,}\s+/
const LEADING_DATE = new RegExp(`^${DATE}(?:[,\\s]+\\d{2}:\\d{2}(?::\\d{2})?)?\\s*`)
const SUMMARY_WORDS = ['остаток', 'баланс', 'итого', 'оборот', 'всего', 'сальдо']
const GENERIC_SERVICE_LINES = [
  'Страница', 'стр.', 'Дата', 'Итого', 'Баланс', 'Остаток', 'Всего', 'Выписка',
  'Сумма', 'Продолжение', 'Подпись', 'Описание операции',
]
const INCOME_WORDS = [
  'пополнение', 'зачисление', 'поступление', 'возврат', 'кэшбэк', 'кешбэк', 'cashback',
  'зарплат', 'аванс', 'перевод от', 'перевод с ', 'входящий', 'проценты', 'капитализац',
]
const MAX_CONTINUATION_LINES = 2

interface Amount { sign: string; number: string; currency: string; start: number; end: number }

/** Символ перед суммой проверяется отдельно: просмотр назад в регулярных выражениях ломает старые iPhone. */
function findAmounts(text: string): Amount[] {
  const found: Amount[] = []
  let start = 0
  while (start < text.length) {
    GENERIC_AMOUNT.lastIndex = start
    const match = start > 0 && BEFORE_AMOUNT_FORBIDDEN.test(text[start - 1]) ? null : GENERIC_AMOUNT.exec(text)
    if (!match) {
      start += 1
      continue
    }
    const end = start + match[0].length
    found.push({ sign: (match[1] ?? '').trim(), number: match[2], currency: match[3] ?? '', start, end })
    start = end
  }
  return found
}

type GenericRow = ParsedOperation & { sign: '+' | '-' | '' }

function parseGenericRow(line: string): GenericRow | null {
  const match = GENERIC_ROW.exec(line.trim())
  if (!match) return null
  const rest = match[3]
  const amounts = findAmounts(rest)
  if (!amounts.length) return null

  const amount = amounts.find((item) => RUBLES.has(item.currency)) ?? amounts[0]
  const description = `${rest.slice(0, amounts[0].start)} ${rest.slice(amounts[amounts.length - 1].end)}`
    .trim().replace(/\s+/g, ' ').replace(LEADING_CODE, '')
  if (includesAny(description.toLowerCase(), SUMMARY_WORDS)) return null

  let balance: number | null = null
  if (amounts.length === 2 && amount === amounts[0] && !amounts[1].sign) {
    const sameCurrency = amounts.every((item) => RUBLES.has(item.currency || '₽'))
    if (sameCurrency && amounts[0].number !== amounts[1].number) balance = parseMoney(amounts[1].number)
  }

  return {
    transaction_date: isoDate(match[1], match[2]),
    amount: parseMoney(amount.number),
    sign: amount.sign === '+' ? '+' : amount.sign ? '-' : '',
    balance,
    category: 'other',
    description,
  }
}

function parseGenericLines(lines: string[]): ParsedOperation[] {
  const rows: GenericRow[] = []
  let current: GenericRow | undefined
  let continuation = 0
  for (const line of lines) {
    const row = parseGenericRow(line)
    if (row) {
      current = row
      continuation = 0
      rows.push(row)
      continue
    }
    if (!current || continuation >= MAX_CONTINUATION_LINES) continue
    if (includesAny(line, GENERIC_SERVICE_LINES)) {
      continuation = MAX_CONTINUATION_LINES
      continue
    }
    appendDescription(current, line.replace(LEADING_DATE, ''))
    continuation += 1
  }

  // Знак суммы: если он напечатан — берём его. Если банк ставит «+» только у поступлений,
  // суммы без знака — расходы, если «−» только у расходов — поступления. Иначе решают слова.
  const hasPlus = rows.some((row) => row.sign === '+')
  const hasMinus = rows.some((row) => row.sign === '-')
  return rows.map(({ sign, ...operation }) => {
    let income = sign === '+'
    if (!sign) income = hasPlus !== hasMinus ? hasMinus : includesAny(operation.description.toLowerCase(), INCOME_WORDS)
    return { ...operation, amount: income ? operation.amount : -operation.amount }
  })
}

const PARSERS: [string, (lines: string[]) => ParsedOperation[]][] = [
  [SBER, parseSberLines],
  [TBANK, parseTbankLines],
  [VTB, parseVtbLines],
]

export function parseStatement(rawLines: string[]): { bank: string; operations: ParsedOperation[] } {
  const lines = rawLines.map((line) => line.trim()).filter(Boolean)
  const bank = detectBank(lines)
  const generic = parseGenericLines(lines)
  // Сначала разбор под банк из шапки, потом под остальные известные форматы.
  // Формат подходит, если нашёл не меньше операций, чем универсальный разбор:
  // так строки, которые точный формат не понял, не теряются молча.
  const ordered = [...PARSERS].sort(([a], [b]) => Number(a !== bank) - Number(b !== bank))
  let operations = generic
  for (const [, parse] of ordered) {
    const found = parse(lines)
    if (found.length && found.length >= generic.length) {
      operations = found
      break
    }
  }
  return {
    bank,
    operations: operations.map((operation) => ({ ...operation, category: categorize(operation.category, operation.description) })),
  }
}
