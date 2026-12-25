/** Складывает суммы в копейках: 0,1 + 0,2 здесь ровно 0,3. */
export function sumMoney(values: number[]): number {
  return values.reduce((sum, value) => sum + Math.round(value * 100), 0) / 100
}

/** Округление «к чётному», как в формулах отчёта: 12,5 → 12, 13,5 → 14. */
export function toFixedEven(value: number, digits: number): string {
  const [whole, fraction] = Math.abs(value).toFixed(80).split('.')
  const kept = whole + fraction.slice(0, digits)
  const isTie = /^50*$/.test(fraction.slice(digits))
  if (!isTie || Number(kept[kept.length - 1]) % 2) return value.toFixed(digits)
  return `${value < 0 ? '-' : ''}${whole}${digits ? `.${fraction.slice(0, digits)}` : ''}`
}

export const roundEven = (value: number, digits: number) => Number(toFixedEven(value, digits))
