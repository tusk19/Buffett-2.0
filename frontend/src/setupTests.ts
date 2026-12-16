import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// jsdom не умеет прокручивать страницу.
window.scrollTo = vi.fn()

afterEach(() => {
  cleanup()
  sessionStorage.clear()
  localStorage.clear()
})
