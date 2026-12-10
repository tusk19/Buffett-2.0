import { afterEach, expect, test, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { FileUpload } from './FileUpload'


afterEach(() => {
  Reflect.deleteProperty(navigator, 'clipboard')
  vi.unstubAllGlobals()
})


test('file upload rejects a non-PDF with a visible Russian error', () => {
  const onUpload = vi.fn()
  render(<FileUpload onUpload={onUpload} uploading={false} />)

  const input = screen.getByLabelText('Выберите PDF-файл')
  fireEvent.change(input, {
    target: { files: [new File(['text'], 'notes.txt', { type: 'text/plain' })] },
  })

  expect(onUpload).not.toHaveBeenCalled()
  expect(screen.getByRole('alert')).toHaveTextContent('PDF')
})


test('file upload ignores a repeated drop while uploading', () => {
  const onUpload = vi.fn()
  render(<FileUpload onUpload={onUpload} uploading />)
  const dropZone = screen.getByRole('status').parentElement!
  const file = new File(['%PDF'], 'second.pdf', { type: 'application/pdf' })

  fireEvent.drop(dropZone, { dataTransfer: { files: [file] } })

  expect(onUpload).not.toHaveBeenCalled()
})


test('demo statement is fetched and uploaded like a real file', async () => {
  const onUpload = vi.fn()
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(new Blob(['%PDF-demo']), { status: 200 })))
  render(<FileUpload onUpload={onUpload} uploading={false} />)

  fireEvent.click(screen.getByRole('button', { name: 'ВТБ' }))

  await vi.waitFor(() => expect(onUpload).toHaveBeenCalledTimes(1))
  expect(onUpload.mock.calls[0][0].name).toBe('demo-vtb.pdf')
  expect(vi.mocked(fetch)).toHaveBeenCalledWith('/demo/demo-vtb.pdf')
  vi.unstubAllGlobals()
})


test('file upload accepts one valid PDF', () => {
  const onUpload = vi.fn()
  render(<FileUpload onUpload={onUpload} uploading={false} />)
  const file = new File(['%PDF'], 'statement.pdf', { type: 'application/pdf' })

  fireEvent.change(screen.getByLabelText('Выберите PDF-файл'), { target: { files: [file] } })

  expect(onUpload).toHaveBeenCalledWith(file)
})


test('clipboard button reports when there is no PDF to insert', async () => {
  const onUpload = vi.fn()
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { read: vi.fn().mockResolvedValue([]) },
  })
  render(<FileUpload onUpload={onUpload} uploading={false} />)

  fireEvent.click(screen.getByRole('button', { name: 'Вставить из буфера' }))

  await vi.waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('В буфере нет PDF'))
  expect(onUpload).not.toHaveBeenCalled()
})


test.each(['application/pdf', 'com.adobe.pdf'])('clipboard button reads PDF clipboard type %s', async (clipboardType) => {
  const onUpload = vi.fn()
  const pdf = new Blob(['%PDF'], { type: clipboardType })
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { read: vi.fn().mockResolvedValue([{ types: [clipboardType], getType: vi.fn().mockResolvedValue(pdf) }]) },
  })
  render(<FileUpload onUpload={onUpload} uploading={false} />)

  fireEvent.click(screen.getByRole('button', { name: 'Вставить из буфера' }))

  await vi.waitFor(() => expect(onUpload).toHaveBeenCalledTimes(1))
  expect(onUpload.mock.calls[0][0]).toBeInstanceOf(File)
  expect(onUpload.mock.calls[0][0].name).toMatch(/^vypiska-iz-bufera-\d+\.pdf$/)
  expect(onUpload.mock.calls[0][0].type).toBe('application/pdf')
})


test('clipboard button rejects non-PDF content', async () => {
  const onUpload = vi.fn()
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { read: vi.fn().mockResolvedValue([{ types: ['text/plain'], getType: vi.fn() }]) },
  })
  render(<FileUpload onUpload={onUpload} uploading={false} />)

  fireEvent.click(screen.getByRole('button', { name: 'Вставить из буфера' }))

  await vi.waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('В буфере нет PDF'))
  expect(onUpload).not.toHaveBeenCalled()
})
