import { beforeEach, expect, test, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { FinancialAdvisor } from './FinancialAdvisor'
import { apiClient } from '../apiclient/apiClient'

vi.mock('../apiclient/apiClient', () => ({
  apiClient: { generate_insights: vi.fn(), get_macro_indicators: vi.fn() },
}))

const insights = {
  observations: ['Норма сбережений составляет 50%'],
  tips: [{
    kind: 'savings' as const,
    title: 'Хорошая норма сбережений',
    text: 'Остаётся 50% дохода',
    formula: 'Норма сбережений = (Доходы − Расходы) / Доходы × 100%',
    calculation: '(1 000 ₽ − 500 ₽) / 1 000 ₽ × 100% = 50,0%',
    figure: '50,0%',
    figure_label: 'дохода осталось',
  }, {
    kind: 'inflation' as const,
    title: 'Остаток лежит без процентов',
    text: 'Инфляция съест часть остатка',
    formula: 'Реальная доходность = (1 + ставка) / (1 + инфляция) − 1',
    calculation: '(1 + 14,00%) / (1 + 6,35%) − 1 = 7,19%',
    figure: '30 ₽',
    figure_label: 'съест инфляция за год',
  }],
  metrics: { income: 1000, expenses: 500, balance: 500, savings_rate: 50 },
  macro: null,
  source: 'local_rules' as const,
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(apiClient.get_macro_indicators).mockReturnValue(new Promise(() => {}))
})


test('tips load automatically and show the key figure and calculation', async () => {
  vi.mocked(apiClient.generate_insights).mockResolvedValue(insights)
  render(<FinancialAdvisor hasTransactions dataVersion={0} />)

  expect(await screen.findByRole('heading', { name: 'Хорошая норма сбережений' })).toBeInTheDocument()
  expect(screen.getByText('50,0%')).toBeInTheDocument()
  expect(screen.getByText('дохода осталось')).toBeInTheDocument()
  expect(screen.getByText('(1 000 ₽ − 500 ₽) / 1 000 ₽ × 100% = 50,0%')).toBeInTheDocument()
  expect(screen.getByText(/Норма сбережений = \(Доходы/)).toBeInTheDocument()
  expect(screen.getByText('30 ₽')).toHaveClass('negative')
  expect(screen.getByText(/У каждого совета есть формула и расчёт/)).toBeInTheDocument()
})


test('advisor requests tips for the selected statement and reloads on change', async () => {
  vi.mocked(apiClient.generate_insights).mockResolvedValue(insights)
  const view = render(<FinancialAdvisor statementId="statement-1" hasTransactions dataVersion={0} />)

  await screen.findByRole('heading', { name: 'Хорошая норма сбережений' })
  expect(apiClient.generate_insights).toHaveBeenCalledWith('statement-1', expect.any(AbortSignal))

  view.rerender(<FinancialAdvisor statementId="statement-2" hasTransactions dataVersion={0} />)
  await waitFor(() => expect(apiClient.generate_insights).toHaveBeenLastCalledWith('statement-2', expect.any(AbortSignal)))
})


test('advisor does not request tips without transactions', () => {
  render(<FinancialAdvisor hasTransactions={false} dataVersion={0} />)
  expect(apiClient.generate_insights).not.toHaveBeenCalled()
})


test.each(['resolve', 'reject'])('advisor ignores a late %s after the selected statement changes', async (outcome) => {
  let settleFirst!: () => void
  vi.mocked(apiClient.generate_insights)
    .mockReturnValueOnce(new Promise((resolve, reject) => {
      settleFirst = () => outcome === 'resolve' ? resolve(insights) : reject(new Error('Устаревшая ошибка'))
    }))
    .mockReturnValue(new Promise(() => {}))
  const view = render(<FinancialAdvisor statementId="statement-a" hasTransactions dataVersion={0} />)

  view.rerender(<FinancialAdvisor statementId="statement-b" hasTransactions dataVersion={0} />)
  await act(async () => { settleFirst() })

  expect(screen.queryByRole('heading', { name: 'Хорошая норма сбережений' })).not.toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})


test('advisor shows an inline error with a retry', async () => {
  vi.mocked(apiClient.generate_insights)
    .mockRejectedValueOnce(new Error('Сервер недоступен'))
    .mockResolvedValue(insights)
  render(<FinancialAdvisor hasTransactions dataVersion={0} />)

  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Сервер недоступен'))
  fireEvent.click(screen.getByRole('button', { name: 'Повторить' }))
  expect(await screen.findByRole('heading', { name: 'Хорошая норма сбережений' })).toBeInTheDocument()
})
