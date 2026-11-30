import { expect, test, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MacroIndicators } from './MacroIndicators'
import { apiClient } from '../apiclient/apiClient'

vi.mock('../apiclient/apiClient', () => ({
  apiClient: { get_macro_indicators: vi.fn() },
}))

const indicators = {
  key_rate: 14,
  key_rate_date: '09.11.2026',
  inflation: 6.35,
  inflation_period: '09.2026',
  inflation_target: 4,
  source: 'Банк России',
  source_urls: ['https://www.cbr.ru/hd_base/KeyRate/', 'https://www.cbr.ru/hd_base/infl/'],
}


test('shows official Central Bank indicators and source links', async () => {
  vi.mocked(apiClient.get_macro_indicators).mockResolvedValue(indicators)
  render(<MacroIndicators />)

  expect(await screen.findByText('14%')).toBeInTheDocument()
  expect(screen.getByText('6,35%')).toBeInTheDocument()
  expect(screen.getByText('7,19%')).toBeInTheDocument()
  expect(screen.getByText(/Ключевая ставка ЦБ/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'ключевая ставка' })).toHaveAttribute('href', indicators.source_urls[0])
  expect(screen.getByRole('link', { name: 'инфляция' })).toHaveAttribute('href', indicators.source_urls[1])
})


test('marks stale indicators', async () => {
  vi.mocked(apiClient.get_macro_indicators).mockResolvedValue({ ...indicators, is_stale: true })
  render(<MacroIndicators />)

  expect(await screen.findByText(/показаны последние значения/)).toBeInTheDocument()
})


test('shows a retry action when official indicators are unavailable', async () => {
  vi.mocked(apiClient.get_macro_indicators)
    .mockRejectedValueOnce(new Error('Показатели временно недоступны'))
    .mockResolvedValueOnce(indicators)
  render(<MacroIndicators />)

  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Показатели временно недоступны'))
  fireEvent.click(screen.getByRole('button', { name: 'Повторить' }))
  expect(await screen.findByText('14%')).toBeInTheDocument()
})
