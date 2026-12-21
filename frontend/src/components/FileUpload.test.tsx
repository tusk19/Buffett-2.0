import { afterEach, expect, test, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { FileUpload } from './FileUpload'


afterEach(() => {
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

  fireEvent.drop(dropZone, { dataTransfer: { types: ['Files'], files: [file] } })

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


test('statement help explains where to download a transaction PDF in each supported bank', () => {
  render(<FileUpload onUpload={vi.fn()} uploading={false} />)

  const summary = screen.getByText('Где взять выписку в банке?')
  const details = summary.closest('details')
  expect(details).not.toHaveAttribute('open')
  fireEvent.click(summary)
  expect(details).toHaveAttribute('open')

  expect(screen.getByText('Выписки и справки')).toBeInTheDocument()
  expect(screen.getByText('Справка о движении средств')).toBeInTheDocument()
  expect(screen.getByText('Справки и выписки')).toBeInTheDocument()
  expect(screen.getByText(/со списком операций/)).toBeInTheDocument()
})


test('file upload accepts one valid PDF', () => {
  const onUpload = vi.fn()
  render(<FileUpload onUpload={onUpload} uploading={false} />)
  const file = new File(['%PDF'], 'statement.pdf', { type: 'application/pdf' })

  fireEvent.change(screen.getByLabelText('Выберите PDF-файл'), { target: { files: [file] } })

  expect(onUpload).toHaveBeenCalledWith(file)
})


test('file dropped anywhere on the page is accepted, two files are not', () => {
  const onUpload = vi.fn()
  render(<FileUpload onUpload={onUpload} uploading={false} />)
  const file = new File(['%PDF'], 'statement.pdf', { type: 'application/pdf' })

  fireEvent.drop(document.body, { dataTransfer: { types: ['Files'], files: [file, file] } })
  expect(screen.getByRole('alert')).toHaveTextContent('За раз можно загрузить один файл')
  expect(onUpload).not.toHaveBeenCalled()

  fireEvent.drop(document.body, { dataTransfer: { types: ['Files'], files: [file] } })
  expect(onUpload).toHaveBeenCalledWith(file)
})
