export const INTERNAL_TRANSFER = 'Между своими счетами'
export const OTHER_OPERATIONS = 'Прочие операции'

const GENERIC_CATEGORIES = new Set(['', 'other', 'прочие', 'прочие операции'])

// Переводы между своими счетами — не доход и не расход: деньги просто лежат в другом месте.
const INTERNAL_TRANSFER_KEYWORDS = [
  'внутренний перевод', 'между своими', 'между собственными', 'собственных средств', 'между счетами',
  'на свой счет', 'на свой счёт', 'со своего счета', 'со своего счёта', 'накопительн', 'копилк', 'на вклад',
  'со вклада', 'с вклада', 'пополнение вклада',
]
// Проценты на накопительный счёт или вклад — это доход, а не перевод.
const INTEREST_KEYWORDS = ['процент', 'капитализац']

const BANK_CATEGORY_ALIASES = new Map([
  ['рестораны и кафе', 'Кафе и рестораны'],
  ['фастфуд', 'Кафе и рестораны'],
  ['связь', 'Связь и интернет'],
  ['мобильная связь', 'Связь и интернет'],
  ['коммунальные платежи', 'ЖКХ'],
  ['жкх', 'ЖКХ'],
  ['аптеки', 'Здоровье'],
  ['медицина', 'Здоровье'],
  ['перевод на карту', 'Переводы'],
  ['перевод с карты', 'Переводы'],
  ['прочие расходы', 'Прочие операции'],
  ['здоровье и красота', 'Здоровье'],
  ['отдых и развлечения', 'Развлечения'],
  ['коммунальные платежи, связь, интернет.', 'ЖКХ и связь'],
  ['перевод сбп', 'Переводы'],
  ['местный транспорт', 'Транспорт'],
  ['такси', 'Транспорт'],
])

// Банки часто пишут магазины латиницей (PEREKRESTOK, MAGNIT), поэтому у сетей есть оба написания.
const CATEGORY_KEYWORDS: [string, string[]][] = [
  ['Зарплата', [
    'зарплат', 'заработн', 'аванс по зп',
  ]],
  ['Маркетплейсы', [
    'ozon', 'wildberries', 'вайлдберриз', 'aliexpress', 'яндекс маркет', 'yandex.market', 'мегамаркет',
    'megamarket',
  ]],
  ['Супермаркеты', [
    'auchan', 'ашан', 'пятерочка', 'пятёрочка', 'pyaterochka', 'магнит', 'magnit', 'перекресток',
    'перекрёсток', 'perekrestok', 'дикси', 'dixy', 'лента', 'lenta', 'вкусвилл', 'vkusvill', 'самокат',
    'samokat', 'красное&белое', 'krasnoe&beloe', 'продукты', 'produkty', 'азбука вкуса', 'azbuka vkusa',
  ]],
  ['Кафе и рестораны', [
    'kfc', 'burger', 'starbucks', 'кафе', 'cafe', 'ресторан', 'restoran', 'шоколадница', 'вкусно и точка',
    'vkusno i tochka', 'vkusnoitochka', 'додо', 'dodo', 'теремок', 'teremok', 'кофейн', 'cofix', 'кофе',
    'coffee', 'kofe', 'пекарн', 'pekarnya', 'netmonet', 'чаевые',
  ]],
  ['Транспорт', [
    'яндекс go', 'yandex go', 'yandex.go', 'такси', 'taxi', 'метро', 'mosmetro', 'vending metro',
    'mos.transport', 'аэрофлот', 'ржд', 'заправка', 'азс', 'тройка', 'troika', 'whoosh', 'urent',
    'аэроэкспресс', 'aeroexpress',
  ]],
  ['Связь и интернет', [
    'мтс', 'билайн', 'мегафон', 'теле2', 'ростелеком',
  ]],
  ['ЖКХ', [
    'жкх', 'мосэнерго', 'мосэнергосбыт', 'квартплата', 'коммунальн',
  ]],
  ['Здоровье', [
    'аптека', 'apteka', 'pharmacy', 'клиника', 'стоматолог',
  ]],
  ['Образование', [
    'курс', 'школа', 'учебн', 'skyeng', 'stepik',
  ]],
  ['Развлечения', [
    'кино', 'steam', 'netflix', 'spotify', 'okko', 'кинопоиск', 'kinopoisk', 'яндекс плюс', '*plus', 'ivi',
    'подписк',
  ]],
  ['Кэшбэк и проценты', [
    'кэшбэк', 'кешбэк', 'cashback', 'проценты на', 'проценты по', 'начисление процент', 'выплата процент',
    'капитализац',
  ]],
  ['Комиссии банка', [
    'плата за оповещения', 'комиссия банка', 'плата за обслуживание', 'sms-информ',
  ]],
  ['Переводы', [
    'перевод', 'сбп', 'система быстрых платежей', 'пополнение',
  ]],
]

const hasAny = (text: string, words: string[]) => words.some((word) => text.includes(word))

export function categorize(category: string, description: string): string {
  const current = category.trim().replace(/\s+/g, ' ')
  const key = current.toLowerCase()
  const text = description.toLowerCase()
  const both = `${key} ${text}`
  if (hasAny(both, INTERNAL_TRANSFER_KEYWORDS) && !hasAny(both, INTEREST_KEYWORDS)) return INTERNAL_TRANSFER
  const alias = BANK_CATEGORY_ALIASES.get(key)
  if (alias) return alias
  if (!GENERIC_CATEGORIES.has(key)) return current
  return CATEGORY_KEYWORDS.find(([, words]) => hasAny(text, words))?.[0] ?? OTHER_OPERATIONS
}
