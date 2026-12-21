import {
  ArrowLeftRight, Banknote, Bus, CarFront, Clapperboard, Coins, GraduationCap, HeartPulse, House, Landmark,
  ReceiptRussianRuble, Repeat, ShoppingBasket, ShoppingBag, Smartphone, Utensils,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export interface CategoryStyle {
  color: string
  /** Цвет значка поверх color. */
  on: string
  Icon: LucideIcon
}

const INK = '#17181c'
const WHITE = '#ffffff'

// Цвет закреплён за категорией, а не за её местом в списке: при смене выписки он не меняется.
const STYLES: Record<string, CategoryStyle> = {
  'Супермаркеты': { color: '#16a75c', on: WHITE, Icon: ShoppingBasket },
  'Маркетплейсы': { color: '#6b2fd6', on: WHITE, Icon: ShoppingBag },
  'ЖКХ': { color: '#3b8dff', on: WHITE, Icon: House },
  'Кафе и рестораны': { color: '#ee6410', on: WHITE, Icon: Utensils },
  'Транспорт': { color: '#ddb013', on: INK, Icon: Bus },
  'Развлечения': { color: '#e554ae', on: WHITE, Icon: Clapperboard },
  'Здоровье': { color: '#c9363b', on: WHITE, Icon: HeartPulse },
  'Связь и интернет': { color: '#27bedb', on: INK, Icon: Smartphone },
  'Образование': { color: '#25308f', on: WHITE, Icon: GraduationCap },
  'Переводы': { color: '#7a4a14', on: WHITE, Icon: ArrowLeftRight },
  'Комиссии банка': { color: '#4b586c', on: WHITE, Icon: Landmark },
  'Выдача наличных': { color: '#007f73', on: WHITE, Icon: Banknote },
  'Одежда и аксессуары': { color: '#ad3f8c', on: WHITE, Icon: ShoppingBag },
  'Все для дома': { color: '#7255d9', on: WHITE, Icon: House },
  'Автомобиль': { color: '#4a6572', on: WHITE, Icon: CarFront },
  'ЖКХ и связь': { color: '#008fc4', on: WHITE, Icon: Smartphone },
  'Прочие операции': { color: '#a3a9b2', on: INK, Icon: ReceiptRussianRuble },
  // Не расходы: в графиках их нет, нейтральный значок нужен только в списке операций.
  'Зарплата': { color: '#e4e6ea', on: INK, Icon: Banknote },
  'Кэшбэк и проценты': { color: '#e4e6ea', on: INK, Icon: Coins },
  'Между своими счетами': { color: '#e4e6ea', on: INK, Icon: Repeat },
}

const FALLBACK = STYLES['Прочие операции']

export function categoryStyle(name: string | null | undefined): CategoryStyle {
  return (name && STYLES[name]) || FALLBACK
}

/** Название категории из заголовка совета: «Лимит на категорию «Супермаркеты»» → «Супермаркеты». */
export function categoryInText(text: string): string | undefined {
  return Object.keys(STYLES).find((name) => text.includes(`«${name}»`))
}
