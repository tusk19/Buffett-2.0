import { describe, expect, it } from 'vitest'
import { categoryStyle } from './categories'

const NEW_EXPENSE_CATEGORIES = [
  'Выдача наличных',
  'Одежда и аксессуары',
  'Все для дома',
  'Автомобиль',
  'ЖКХ и связь',
]

describe('categoryStyle', () => {
  it.each(NEW_EXPENSE_CATEGORIES)('gives %s its own non-gray style', (category) => {
    expect(categoryStyle(category).color).not.toBe(categoryStyle('Прочие операции').color)
    expect(categoryStyle(category).Icon).toBeDefined()
  })

  it('uses different colors for the new expense categories', () => {
    const colors = NEW_EXPENSE_CATEGORIES.map((category) => categoryStyle(category).color)
    expect(new Set(colors).size).toBe(colors.length)
  })
})
