import type { InsightsResponse, MacroIndicators, Tip, TipKind, Transaction } from '../apiclient/data-contracts'
import { pluralize } from '../lib/format'
import { categoryTotals, groupBy, isInternalTransfer, totals } from './analytics'
import { roundEven, sumMoney, toFixedEven } from './money'

const SMALL_PURCHASE_LIMIT = 500
const SUBSCRIPTION_KEYWORDS = [
  'netflix', 'spotify', 'okko', 'кинопоиск', 'яндекс плюс', 'ivi', 'apple.com',
  'google play', 'подписк', 'vk музыка', 'premier',
]
const SERVICE_NAMES: [string, string][] = [
  ['яндекс плюс', 'Яндекс Плюс'], ['кинопоиск', 'Кинопоиск'], ['okko', 'Okko'], ['ivi', 'Иви'],
  ['netflix', 'Netflix'], ['spotify', 'Spotify'], ['apple.com', 'Apple'], ['google play', 'Google Play'],
  ['vk музыка', 'VK Музыка'], ['premier', 'Premier'],
]
const PREPOSITIONS = new Set(['И', 'В', 'НА', 'С', 'У', 'К', 'ПО', 'ОТ', 'ДЛЯ', 'ИЗ', 'ЗА', 'ДО'])
const SAVINGS_TARGET_LOW = 10
const SAVINGS_TARGET_GOOD = 20
const DAY_MS = 24 * 60 * 60 * 1000

const NBSP = '\u00a0'

const money = (value: number) => `${toFixedEven(value, 0).replace(/\B(?=(\d{3})+$)/g, NBSP)}${NBSP}₽`
const percent = (value: number) => toFixedEven(value, 1).replace('.', ',')
const precisePercent = (value: number) => toFixedEven(value, 2).replace('.', ',')
/** 14.0 → «14», 6.87 → «6,87». */
const shortPercent = (value: number) => String(roundEven(value, 2)).replace('.', ',')
const timeOf = (iso: string) => Date.parse(`${iso}Z`)

/** Скобки в формуле не рвутся между строками. */
function keepBrackets(text: string): string {
  let depth = 0
  return Array.from(text, (char) => {
    if (char === '(') depth += 1
    if (char === ')') depth -= 1
    return char === ' ' && depth ? NBSP : char
  }).join('')
}

function tip(kind: TipKind, title: string, text: string, formula: string, calculation: string, figure: string, figureLabel: string): Tip {
  return { kind, title, text, formula: keepBrackets(formula), calculation: keepBrackets(calculation), figure, figure_label: figureLabel }
}

function periodDays(transactions: Transaction[]): number {
  const days = transactions.map((item) => item.transaction_date.slice(0, 10)).sort()
  return (Date.parse(days[days.length - 1]) - Date.parse(days[0])) / DAY_MS + 1
}

const merchantKey = (description: string) =>
  description.toLowerCase().replace(/[^a-zа-яё ]+/g, ' ').split(' ').filter(Boolean).slice(0, 3).join(' ')

const isSubscription = (description: string) => SUBSCRIPTION_KEYWORDS.some((word) => description.toLowerCase().includes(word))

/** «РОСТЕЛЕКОМ» → «Ростелеком», а МТС и ЖКХ остаются как есть. Так же названия показаны в списке операций. */
function readableWord(word: string, index: number): string {
  if (word !== word.toUpperCase()) return word
  if (index && PREPOSITIONS.has(word)) return word.toLowerCase()
  return word.length > 3 ? word[0] + word.slice(1).toLowerCase() : word
}

/** Название для совета: известный сервис или начало описания операции. */
function paymentName(description: string): string {
  const text = description.toLowerCase()
  const service = SERVICE_NAMES.find(([keyword]) => text.includes(keyword))
  if (service) return service[1]
  const words = description.replace(/[^A-Za-zА-Яа-яЁё ]+/g, ' ').split(' ').filter(Boolean).slice(0, 3)
  return words.map(readableWord).join(' ') || 'Без описания'
}

interface RegularPayment { name: string; monthly: number }

function findRegularPayments(expenses: Transaction[]): RegularPayment[] {
  const regular: RegularPayment[] = []
  for (const items of groupBy(expenses, (item) => merchantKey(item.description ?? '')).values()) {
    const amounts = items.map((item) => -item.amount)
    const largest = Math.max(...amounts)
    const sameAmount = largest - Math.min(...amounts) <= largest * 0.01
    const times = items.map((item) => timeOf(item.transaction_date)).sort((a, b) => a - b)
    const monthlyGap = times.length >= 2 && times.slice(1).every((time, index) => {
      const days = Math.floor((time - times[index]) / DAY_MS)
      return days >= 25 && days <= 35
    })
    if (items.some((item) => isSubscription(item.description ?? '')) || (sameAmount && monthlyGap)) {
      regular.push({ name: paymentName(items[0].description ?? ''), monthly: largest })
    }
  }
  return regular.sort((a, b) => b.monthly - a.monthly)
}

function savingsRateTip(income: number, expenses: number, savingsRate: number): Tip {
  const build = (title: string, text: string) => tip(
    'savings', title, text,
    `Норма сбережений = (Доходы − Расходы) / Доходы ×${NBSP}100%`,
    `(${money(income)} − ${money(expenses)}) / ${money(income)} ×${NBSP}100% = ${percent(savingsRate)}%`,
    `${percent(savingsRate)}%`, 'дохода осталось',
  )
  if (savingsRate < SAVINGS_TARGET_LOW) {
    return build('Начните откладывать 10% дохода', `Переводите ${money((income * SAVINGS_TARGET_LOW) / 100)} на отдельный счёт сразу после поступления денег.`)
  }
  if (savingsRate < SAVINGS_TARGET_GOOD) {
    return build('Поднимите норму сбережений до 20%', `Чтобы выйти на 20%, откладывайте ${money((income * SAVINGS_TARGET_GOOD) / 100)} за такой же период.`)
  }
  return build('Хорошая норма сбережений', 'Это больше ориентира в 20%. Чтобы остаток не разошёлся на мелочи, сразу переводите его на накопления.')
}

function categoryLimitTip(category: string, amount: number, weeks: number): Tip {
  const weekly = amount / weeks
  const limit = weekly * 0.9
  return tip(
    'limit', `Лимит на категорию «${category}»`,
    `Это самая крупная статья: сейчас на неё уходит ${money(weekly)} в неделю. `
    + `Если тратить на 10% меньше, за месяц сэкономите около ${money((weekly - limit) * 4.33)}.`,
    'Лимит = Расходы категории / Недель в периоде × 0,9',
    `${money(amount)} / ${percent(weeks)} × 0,9 = ${money(limit)} в неделю`,
    money(limit), 'лимит в неделю',
  )
}

function deficitTip(deficit: number, weeks: number): Tip {
  const weeklyCut = deficit / weeks
  return tip(
    'deficit', 'Траты больше доходов',
    `Чтобы выйти в ноль, сокращайте траты примерно на ${money(weeklyCut)} в неделю.`,
    'Сокращение в неделю = (Расходы − Доходы) / Недель в периоде',
    `${money(deficit)} / ${percent(weeks)} = ${money(weeklyCut)}`,
    money(deficit), 'не хватило за период',
  )
}

function regularPaymentsTip(regular: RegularPayment[]): Tip {
  const monthly = sumMoney(regular.map((item) => item.monthly))
  const names = regular.slice(0, 4).map((item) => item.name)
  let listed = names.length > 1 ? `${names.slice(0, -1).join(', ')} и ${names[names.length - 1]}` : names[0]
  if (regular.length > names.length) listed = `${names.join(', ')} и другие`
  const cost = `${regular.length > 1 ? 'вместе стоят' : 'стоит'} ${money(monthly)}`
  return tip(
    'subscriptions', 'Проверьте подписки и регулярные платежи',
    `${listed} ${cost} в месяц. Отключите то, чем не пользуетесь.`,
    `Расход за год = Платежи за месяц ×${NBSP}12`,
    `${money(monthly)} ×${NBSP}12 = ${money(monthly * 12)} в год`,
    money(monthly * 12), 'в год на регулярные платежи',
  )
}

function smallPurchasesTip(count: number, total: number, expenses: number): Tip {
  const share = percent((total / expenses) * 100)
  return tip(
    'small', 'Следите за мелкими покупками',
    `${count} ${pluralize(count, 'покупка', 'покупки', 'покупок')} дешевле ${money(SMALL_PURCHASE_LIMIT)}: вместе это ${share}% всех расходов. `
    + 'Задайте на такие траты общий лимит на неделю.',
    `Доля = Сумма мелких покупок / Все расходы ×${NBSP}100%`,
    `${money(total)} / ${money(expenses)} ×${NBSP}100% = ${share}%`,
    money(total), `на покупки дешевле ${money(SMALL_PURCHASE_LIMIT)}`,
  )
}

function inflationTip(balance: number, macro: MacroIndicators): Tip {
  const inflation = macro.inflation / 100
  const real = (1 + macro.key_rate / 100) / (1 + inflation) - 1
  const cashLoss = balance * (1 - 1 / (1 + inflation))
  return tip(
    'inflation', 'Не держите остаток без процентов',
    `Если ${money(balance)} пролежат год без процентов, купить на них можно будет на ${money(cashLoss)} меньше. `
    + `Вклад под ${shortPercent(macro.key_rate)}% обгонит инфляцию примерно на ${percent(real * 100)}%. Ставки в банках отличаются.`,
    `Потеря = Остаток ×${NBSP}(1 − 1 / (1 + Инфляция))`,
    `${money(balance)} ×${NBSP}(1 − 1 / (1 + ${precisePercent(macro.inflation)}%)) = ${money(cashLoss)}`,
    money(cashLoss), 'съест инфляция за год',
  )
}

export function generateInsights(all: Transaction[], macro: MacroIndicators | null): InsightsResponse {
  const internal = all.filter(isInternalTransfer)
  const transactions = all.filter((item) => !isInternalTransfer(item))
  if (!transactions.length) throw new Error('В выписке только переводы между своими счетами. Доходов и расходов для советов нет')

  const spent = transactions.filter((item) => item.amount < 0)
  const { income, expenses, balance, savingsRate } = totals(transactions)
  const days = periodDays(transactions)
  const weeks = Math.max(roundEven(days / 7, 1), 1)
  const top = categoryTotals(transactions).sort(([, a], [, b]) => b - a)[0]

  const observations = [
    `За ${days} дн. доходы — ${money(income)}, расходы — ${money(expenses)}, остаток — ${money(balance)}.`,
    `Норма сбережений — ${percent(savingsRate)}%: такая доля доходов осталась после расходов.`,
  ]
  if (internal.length) {
    const { income: returned, expenses: moved } = totals(internal)
    const parts = [moved > 0 && `отправлено ${money(moved)}`, returned > 0 && `получено ${money(returned)}`].filter(Boolean)
    observations.push(`Переводы между своими счетами не считаются ни доходом, ни расходом: ${parts.join(', ')}.`)
  }
  if (balance < 0) observations.push(`Расходы превышают доходы на ${money(-balance)}; бюджет за период ушёл в минус.`)
  if (top) observations.push(`Крупнейшая категория расходов — «${top[0]}»: ${money(top[1])} (${percent((top[1] / expenses) * 100)}% всех расходов).`)

  const tips: Tip[] = []
  if (balance < 0) tips.push(deficitTip(-balance, weeks))
  // При дефиците откладывать нечего: совет про норму сбережений спорил бы с советом закрыть дефицит.
  const savingsIsGood = savingsRate >= SAVINGS_TARGET_GOOD
  if (income && balance >= 0 && !savingsIsGood) tips.push(savingsRateTip(income, expenses, savingsRate))
  if (top) tips.push(categoryLimitTip(top[0], top[1], weeks))

  const regular = findRegularPayments(spent)
  if (regular.length) tips.push(regularPaymentsTip(regular))

  const small = spent.map((item) => -item.amount).filter((amount) => amount < SMALL_PURCHASE_LIMIT)
  const smallTotal = sumMoney(small)
  if (small.length >= 5 && (smallTotal / expenses) * 100 >= 10) tips.push(smallPurchasesTip(small.length, smallTotal, expenses))

  if (macro && balance > 0) tips.push(inflationTip(balance, macro))
  if (savingsIsGood) tips.push(savingsRateTip(income, expenses, savingsRate))

  return {
    observations,
    tips,
    metrics: { income, expenses, balance, savings_rate: savingsRate, period_days: days },
    macro,
    source: 'local_rules',
  }
}
